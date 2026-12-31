//! Sorteios. Em produção vêm do sistema; nos testes, de uma semente fixa.

use std::hash::{BuildHasher, Hasher, RandomState};

pub struct Sorte(Option<u64>);

impl Sorte {
    pub fn do_sistema() -> Self {
        Self(None)
    }

    pub fn com_semente(semente: u64) -> Self {
        Self(Some(semente))
    }

    fn proximo(&mut self) -> u64 {
        match &mut self.0 {
            None => getrandom::u64().unwrap_or_else(|_| RandomState::new().build_hasher().finish()),
            // splitmix64
            Some(s) => {
                *s = s.wrapping_add(0x9e37_79b9_7f4a_7c15);
                let mut z = *s;
                z = (z ^ (z >> 30)).wrapping_mul(0xbf58_476d_1ce4_e5b9);
                z = (z ^ (z >> 27)).wrapping_mul(0x94d0_49bb_1331_11eb);
                z ^ (z >> 31)
            }
        }
    }

    /// Inteiro de 0 a `n - 1`. `n` é sempre pequeno: o desvio do resto não importa.
    pub fn ate(&mut self, n: usize) -> usize {
        (self.proximo() % n.max(1) as u64) as usize
    }

    pub fn embaralha<T>(&mut self, lista: &mut [T]) {
        for k in (1..lista.len()).rev() {
            lista.swap(k, self.ate(k + 1));
        }
    }
}
