use std::net::SocketAddr;
use std::sync::LazyLock;
use std::time::Duration;

use boca_a_boca::ajustes::Ajustes;
use boca_a_boca::frases::BANCO;
use boca_a_boca::rede::{Casa, VERSAO};

const RELATORIO: Duration = Duration::from_secs(3600);

#[tokio::main(flavor = "current_thread")]
async fn main() -> std::io::Result<()> {
    // O deploy confere a versão do binário antes de pô-lo no ar.
    if std::env::args().nth(1).as_deref() == Some("versao") {
        println!("{VERSAO}");
        return Ok(());
    }

    LazyLock::force(&BANCO);
    let escuta = std::env::var("BB_ESCUTA").unwrap_or_else(|_| "127.0.0.1:5120".into());
    let origens = std::env::var("BB_ORIGENS").unwrap_or_default();
    let origens = origens.split(',').map(|o| o.trim().to_owned()).filter(|o| !o.is_empty()).collect();
    let casa = Casa::nova(Ajustes { origens, ..Ajustes::default() });

    let porta = tokio::net::TcpListener::bind(&escuta).await?;
    println!("Boca a Boca {VERSAO} em {escuta}");
    let rotas = casa.clone().rotas().into_make_service_with_connect_info::<SocketAddr>();
    let fim = tokio::select! {
        fim = async { axum::serve(porta, rotas).await } => fim,
        () = relata(&casa) => Ok(()),
        () = pedido_de_parada() => Ok(()),
    };
    println!("encerrado com {} salas abertas", casa.salas.abertas());
    fim
}

/// De hora em hora, só contagens, e só se algo aconteceu.
async fn relata(casa: &Casa) {
    let mut antes = (0, 0);
    loop {
        tokio::time::sleep(RELATORIO).await;
        let agora = (casa.salas.criadas(), casa.conexoes());
        if agora != antes {
            let (salas, conexoes) = (agora.0 - antes.0, agora.1 - antes.1);
            println!("última hora: {salas} salas criadas, {conexoes} conexões, {} salas abertas", casa.salas.abertas());
            antes = agora;
        }
    }
}

#[cfg(unix)]
async fn pedido_de_parada() {
    use tokio::signal::unix::{SignalKind, signal};
    let Ok(mut termina) = signal(SignalKind::terminate()) else { return std::future::pending().await };
    tokio::select! {
        _ = termina.recv() => {}
        _ = tokio::signal::ctrl_c() => {}
    }
}

#[cfg(not(unix))]
async fn pedido_de_parada() {
    let _ = tokio::signal::ctrl_c().await;
}
