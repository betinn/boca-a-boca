//! Limites por conexão e por endereço.

use std::collections::HashMap;
use std::net::IpAddr;
use std::sync::{Arc, Mutex, MutexGuard, PoisonError};
use std::time::Duration;

use tokio::time::Instant;

use crate::ajustes::Ajustes;

/// Balde de fichas: enche devagar, cada mensagem tira uma.
pub struct Balde {
    fichas: f64,
    por_segundo: f64,
    cheio: f64,
    visto: Instant,
}

impl Balde {
    pub fn novo(ajustes: &Ajustes, agora: Instant) -> Self {
        Self { fichas: ajustes.rajada, por_segundo: ajustes.mensagens_por_segundo, cheio: ajustes.rajada, visto: agora }
    }

    pub fn tira(&mut self, agora: Instant) -> bool {
        let passou = agora.saturating_duration_since(self.visto).as_secs_f64();
        self.visto = agora;
        self.fichas = (self.fichas + passou * self.por_segundo).min(self.cheio);
        if self.fichas < 1.0 {
            return false;
        }
        self.fichas -= 1.0;
        true
    }
}

#[derive(Default)]
struct Uso {
    conexoes: usize,
    erros: u32,
    /// Do primeiro erro da janela.
    desde: Option<Instant>,
}

impl Uso {
    fn vence(&mut self, janela: Duration, agora: Instant) {
        if self.desde.is_some_and(|desde| agora.saturating_duration_since(desde) >= janela) {
            self.erros = 0;
            self.desde = None;
        }
    }
}

#[derive(Default)]
struct Mapa {
    total: usize,
    usos: HashMap<IpAddr, Uso>,
}

#[derive(Clone)]
pub struct Porteiro {
    ajustes: Arc<Ajustes>,
    mapa: Arc<Mutex<Mapa>>,
}

/// Vale enquanto a conexão existe.
pub struct Passe {
    porteiro: Porteiro,
    ip: IpAddr,
}

impl Porteiro {
    pub fn novo(ajustes: Arc<Ajustes>) -> Self {
        Self { ajustes, mapa: Arc::default() }
    }

    fn mapa(&self) -> MutexGuard<'_, Mapa> {
        self.mapa.lock().unwrap_or_else(PoisonError::into_inner)
    }

    pub fn entra(&self, ip: IpAddr) -> Option<Passe> {
        let ip = rede_de(ip);
        let agora = Instant::now();
        let mut mapa = self.mapa();
        mapa.usos.retain(|_, uso| {
            uso.vence(self.ajustes.janela_de_erros, agora);
            uso.conexoes > 0 || uso.erros > 0
        });
        if mapa.total >= self.ajustes.conexoes {
            return None;
        }
        let uso = mapa.usos.entry(ip).or_default();
        if uso.conexoes >= self.ajustes.conexoes_por_ip {
            return None;
        }
        uso.conexoes += 1;
        mapa.total += 1;
        Some(Passe { porteiro: self.clone(), ip })
    }
}

impl Passe {
    /// Ainda pode tentar entrar numa sala?
    pub fn pode_tentar(&self) -> bool {
        let mut mapa = self.porteiro.mapa();
        mapa.usos.get_mut(&self.ip).is_some_and(|uso| {
            uso.vence(self.porteiro.ajustes.janela_de_erros, Instant::now());
            uso.erros < self.porteiro.ajustes.erros_de_sala
        })
    }

    /// Tentou entrar numa sala que não existe.
    pub fn errou(&self) {
        if let Some(uso) = self.porteiro.mapa().usos.get_mut(&self.ip) {
            uso.erros += 1;
            uso.desde.get_or_insert_with(Instant::now);
        }
    }
}

impl Drop for Passe {
    fn drop(&mut self) {
        let mut mapa = self.porteiro.mapa();
        mapa.total = mapa.total.saturating_sub(1);
        if let Some(uso) = mapa.usos.get_mut(&self.ip) {
            uso.conexoes = uso.conexoes.saturating_sub(1);
        }
    }
}

/// No IPv6 uma pessoa tem uma rede /64 inteira: conta a rede, não o endereço.
fn rede_de(ip: IpAddr) -> IpAddr {
    match ip.to_canonical() {
        IpAddr::V6(v6) => IpAddr::V6((u128::from(v6) >> 64 << 64).into()),
        v4 => v4,
    }
}

#[cfg(test)]
mod testes {
    use super::*;

    #[test]
    fn balde_aguenta_a_rajada_e_enche_de_novo() {
        let t0 = Instant::now();
        let mut balde = Balde::novo(&Ajustes::default(), t0);
        assert!((0..60).all(|_| balde.tira(t0)));
        assert!(!balde.tira(t0));
        let depois = t0 + Duration::from_millis(75);
        assert!(balde.tira(depois));
        assert!(!balde.tira(depois));
    }

    #[test]
    fn porteiro_conta_a_rede_ipv6_e_devolve_o_lugar() {
        let porteiro = Porteiro::novo(Arc::default());
        let ip: IpAddr = "2001:db8::1".parse().unwrap();
        let vizinho: IpAddr = "2001:db8::2".parse().unwrap();
        let mut passes: Vec<_> = (0..16).map(|_| porteiro.entra(ip).unwrap()).collect();
        assert!(porteiro.entra(vizinho).is_none(), "mesma rede /64");
        assert!(porteiro.entra("192.0.2.1".parse().unwrap()).is_some());
        passes.pop();
        assert!(porteiro.entra(vizinho).is_some());
    }
}
