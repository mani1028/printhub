//! ECDH P-256 + HKDF + AES-256-GCM — matches the customer page Web Crypto path.
//! Private key never leaves this PC; the VPS only relays ciphertext.

use aes_gcm::aead::{Aead, KeyInit};
use aes_gcm::{Aes256Gcm, Nonce};
use hkdf::Hkdf;
use p256::ecdh::diffie_hellman;
use p256::elliptic_curve::sec1::ToEncodedPoint;
use p256::{PublicKey, SecretKey};
use rand_core::OsRng;
use serde_json::{json, Value};
use sha2::Sha256;

pub struct ShopCrypto {
    secret: SecretKey,
    pub public_jwk: Value,
}

impl ShopCrypto {
    pub fn generate() -> Result<Self, String> {
        let secret = SecretKey::random(&mut OsRng);
        let public = secret.public_key();
        let public_jwk = public_to_jwk(&public)?;
        Ok(Self { secret, public_jwk })
    }

    pub fn decrypt(&self, enc: &Value, ciphertext: &[u8]) -> Result<Vec<u8>, String> {
        let alg = enc.get("alg").and_then(|v| v.as_str()).unwrap_or("");
        if alg != "ECDH-ES+A256GCM" {
            return Err("Unsupported encryption algorithm".into());
        }
        let iv_b64 = enc.get("iv").and_then(|v| v.as_str()).ok_or("Missing IV")?;
        let eph = enc
            .get("ephemeralPublicJwk")
            .ok_or("Missing ephemeral public key")?;
        let peer = jwk_to_public(eph)?;
        let shared = diffie_hellman(self.secret.to_nonzero_scalar(), peer.as_affine());
        let shared_bytes = shared.raw_secret_bytes();
        let hk = Hkdf::<Sha256>::new(Some(&[]), shared_bytes.as_ref());
        let mut okm = [0u8; 32];
        hk.expand(b"printhub-bridge-v1", &mut okm)
            .map_err(|_| "HKDF failed".to_string())?;
        let iv = b64url_decode(iv_b64)?;
        if iv.len() != 12 {
            return Err("Invalid IV length".into());
        }
        let cipher = Aes256Gcm::new_from_slice(&okm).map_err(|e| e.to_string())?;
        let nonce = Nonce::from_slice(&iv);
        cipher
            .decrypt(nonce, ciphertext)
            .map_err(|_| "Could not decrypt upload — key mismatch or tampered data".to_string())
    }
}

fn public_to_jwk(pk: &PublicKey) -> Result<Value, String> {
    let point = pk.to_encoded_point(false);
    let bytes = point.as_bytes();
    if bytes.len() != 65 || bytes[0] != 0x04 {
        return Err("Unexpected public key encoding".into());
    }
    Ok(json!({
        "kty": "EC",
        "crv": "P-256",
        "x": b64url_encode(&bytes[1..33]),
        "y": b64url_encode(&bytes[33..65]),
    }))
}

fn jwk_to_public(jwk: &Value) -> Result<PublicKey, String> {
    let x = b64url_decode(jwk.get("x").and_then(|v| v.as_str()).ok_or("JWK missing x")?)?;
    let y = b64url_decode(jwk.get("y").and_then(|v| v.as_str()).ok_or("JWK missing y")?)?;
    if x.len() != 32 || y.len() != 32 {
        return Err("Invalid JWK coordinates".into());
    }
    let mut uncompressed = [0u8; 65];
    uncompressed[0] = 0x04;
    uncompressed[1..33].copy_from_slice(&x);
    uncompressed[33..65].copy_from_slice(&y);
    PublicKey::from_sec1_bytes(&uncompressed).map_err(|_| "Invalid EC public key".into())
}

fn b64url_encode(data: &[u8]) -> String {
    use base64::Engine;
    base64::engine::general_purpose::URL_SAFE_NO_PAD.encode(data)
}

fn b64url_decode(s: &str) -> Result<Vec<u8>, String> {
    use base64::Engine;
    base64::engine::general_purpose::URL_SAFE_NO_PAD
        .decode(s)
        .or_else(|_| base64::engine::general_purpose::URL_SAFE.decode(s))
        .map_err(|e| e.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn roundtrip_jwk_shape() {
        let c = ShopCrypto::generate().unwrap();
        assert_eq!(c.public_jwk["kty"], "EC");
        assert_eq!(c.public_jwk["crv"], "P-256");
        assert!(c.public_jwk.get("x").is_some());
        assert!(c.public_jwk.get("y").is_some());
    }
}
