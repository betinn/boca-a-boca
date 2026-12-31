/* Salas de verdade: cada um no seu celular. O servidor manda o retrato da sala (servidor/PROTOCOLO.md) e daqui sai a tela
   certa para ele (temas/CONTRATO-SALAS.md). Nada da partida é guardado aqui, fora os áudios e o que ainda falta entregar. */
window.Salas = function (B) {
  'use strict';
  const { E, mostrar, trancar, telaInicio, grava, lido } = B, SR = 16000; // todos emendam na mesma taxa: a fita sai igual em todos
  const ERROS = { sala_inexistente: 'Essa sala não existe', sala_cheia: 'Sala cheia', em_jogo: 'Partida em andamento', lotado: 'Servidor cheio, tente daqui a pouco',
    nome: 'Esse nome não vale', protocolo: 'Algo deu errado, entre de novo', muitas_tentativas: 'Tentativas demais, espere um pouco', tirado: 'Você foi tirado da sala',
    outra_conexao: 'Sala aberta em outra aba', sem_servidor: 'Sem ligação com o servidor' };
  const barra = document.querySelector('#rede');
  let R = null;          // o último retrato
  let chave = '';        // a tela montada
  let aoMudar = null;    // a tela montada quer saber do retrato novo: (antes) => {}
  let entregue = null;   // { base, msg }: o que este aparelho já terminou nesta fase
  let gravados = new Map(); // 'frase:pedaco' -> PCM, os meus pedaços da rodada
  let rodada = null;     // { id, n, frases, pecas }: o que chegou para emendar
  let fitas = new Map(); // 'rodada:frase' -> montagem, da partida inteira
  let aoEmendar = null, falsa = false, nomes = {}, entrada = null;

  /* ---------- código e endereço ---------- */
  const arruma = (s) => { const m = /^\s*([a-z]{4,5})[\s-]*(\d{3})\s*$/i.exec(s || ''); return m ? `${m[1].toUpperCase()}-${m[2]}` : null; };
  const noEndereco = (codigo) => { try { history.replaceState(null, '', '/' + (codigo || '') + location.search); } catch (e) { /* aberto como arquivo */ } };
  const esquece = () => { try { localStorage.removeItem('bb-sala'); } catch (e) { /* sem armazenamento */ } };

  /* ---------- entrar e sair ---------- */
  const ouvinte = { sala: aoRetrato, audio: aoAudio, erro: aoErro, caiu() { barra.hidden = false; } };
  // codigo vazio cria a sala; falhou(texto) só antes do primeiro retrato
  function entrar(codigo, nome, falhou) {
    limpa(); entrada = { codigo, falhou };
    if (codigo) Rede.entrar(codigo, nome, ouvinte); else Rede.criar(nome, ouvinte);
  }
  function limpa() {
    R = null; chave = ''; aoMudar = aoEmendar = entregue = rodada = entrada = null; falsa = false; nomes = {};
    gravados = new Map(); fitas = new Map(); barra.hidden = true; Som.fecharMic();
  }
  // solta a sala sem mexer na tela
  function larga() { Rede.sair(); limpa(); esquece(); }
  function sair(aviso) { larga(); noEndereco(null); telaInicio({ aviso }); }
  function aoErro(cod) {
    const texto = ERROS[cod] || ERROS.protocolo, e = entrada, estava = R;
    if (cod !== 'outra_conexao' && cod !== 'sem_servidor') esquece(); // na outra aba a sala continua
    const semSaida = ['sala_inexistente', 'sala_cheia', 'em_jogo', 'tirado'].includes(cod); // o convite não serve mais: libera para criar outra
    if (e && e.falhou && !(semSaida && arruma(location.pathname.replace(/^\/|\/$/g, '')))) { entrada = null; return e.falhou(texto); } // corrige ali mesmo
    const codigo = semSaida ? null : estava ? estava.codigo : e && e.codigo;
    limpa(); noEndereco(codigo); telaInicio({ codigo, aviso: estava && cod === 'sala_inexistente' ? 'A sala acabou' : texto });
  }
  // abertura da página: endereço de sala conhecida volta direto para ela; de sala nova é convite
  function chegada() {
    const codigo = arruma(location.pathname.replace(/^\/|\/$/g, '')), nome = lido('bb-nome');
    if (!codigo || lido('bb-sala') !== codigo || !nome) return telaInicio({ codigo });
    mostrar('espera', { texto: 'voltando para a sala...' }, {}); entrar(codigo, nome, null);
  }
  barra.querySelector('[data-acao=sair]').addEventListener('click', () => sair());

  /* ---------- do retrato para a tela ---------- */
  const eu = () => R.jogadores.find((j) => j.k === R.eu);
  const pessoa = (k) => ({ nome: nomes[k] || '', k });
  const base = (r) => [r.fase, r.rodada, { gravar: () => r.meus.map((x) => x.txt + x.tom), noar: () => r.cursor, revela: () => r.cursor, final: () => r.fitas.map((f) => f.texto) }[r.fase] || (() => '')].map((x) => (typeof x === 'function' ? x() : x)).join('/');
  const comum = () => ({ sala: true, manda: R.dono === R.eu, quemManda: nomes[R.dono] || '' });
  const seguir = () => Rede.mandar(R.cursor == null ? { t: 'seguir', fase: R.fase } : { t: 'seguir', fase: R.fase, cursor: R.cursor });
  const TELAS = { sala: telaSala, gravar: telaMeus, noar: telaFita, palpite: telaPalpites, revela: telaFita, placar: telaPlacar, voto: telaVotar, final: telaFinal };

  function aoRetrato(r, nova) {
    const antes = R; R = r; entrada = null; barra.hidden = true;
    r.jogadores.forEach((j) => { nomes[j.k] = j.nome; });
    if (!r.meus) r.meus = [];
    if (!antes) { E.fase = 'rede'; E.demo = E.auto = E.falsa = false; grava('bb-sala', r.codigo); noEndereco(r.codigo); B.trancarTela(); }
    if (!antes || base(antes) !== base(r)) {
      entregue = null; gravados = new Map(); aoEmendar = null;
      if (r.fase !== 'gravar') Som.fecharMic();
      if (r.fase === 'gravar' && !r.rodada) fitas = new Map();
    }
    if (r.frases) juntar(r);
    if (nova) entregar();
    atual(antes);
  }
  // as telas comuns mudam se o dono mudar (a fita se refaz sozinha, sem parar o som)
  function atual(antes) {
    const j = eu(), minha = R.fase === 'gravar' || R.fase === 'palpite' || R.fase === 'voto';
    const espera = minha && (!j.joga || j.pronto || entregue);
    const c = `${base(R)}/${espera ? 'aguarde' : ''}/${(minha && !espera) || R.cursor != null ? '' : R.dono}`;
    if (c === chave) { if (aoMudar) aoMudar(antes || R); return; }
    chave = c; aoMudar = null;
    if (espera) telaAguarde(); else TELAS[R.fase]();
  }
  // terminei a minha parte: manda e espera os outros
  function terminei(msg) { entregue = { base: base(R), msg }; Rede.mandar(msg); atual(R); }
  // depois de uma queda: o que o servidor ainda não tem vai de novo
  function entregar() {
    if (R.fase === 'gravar') R.meus.forEach((x) => { const pcm = gravados.get(`${x.frase}:${x.pedaco}`); if (pcm && !x.ok) Rede.quadro(x.frase, x.pedaco, pcm); });
    if (entregue && !eu().pronto) Rede.mandar(entregue.msg);
  }

  /* ---------- emenda: sempre com o áudio que voltou do servidor ---------- */
  function juntar(r) {
    const id = r.rodada + '/' + r.frases.map((f) => f.pedacos.map((x) => x.dono + x.tom)).join('/');
    if (!rodada || rodada.id !== id) { if (!r.rodada) fitas = new Map(); rodada = { id, n: r.rodada, pecas: new Map() }; }
    rodada.frases = r.frases; emendar();
  }
  function aoAudio(frase, pedaco, bytes) { if (!rodada || fitas.has(`${rodada.n}:${frase}`)) return; rodada.pecas.set(`${frase}:${pedaco}`, bytes); emendar(); }
  function emendar() {
    rodada.frases.forEach((f, i) => {
      const c = `${rodada.n}:${i}`; if (fitas.has(c)) return;
      const pecas = f.pedacos.map((x, k) => (x.tem ? rodada.pecas.get(`${i}:${k}`) : null));
      if (pecas.includes(undefined)) return; // ainda chegando
      fitas.set(c, Som.montar(pecas.map((b) => b && Som.daRede(b)), SR)); pecas.forEach((_, k) => rodada.pecas.delete(`${i}:${k}`));
    });
    if (aoEmendar) aoEmendar();
  }
  // mostra a tela quando as fitas pedidas estiverem emendadas
  function comFitas(quais, fn) {
    const c = chave, ver = () => { if (c !== chave) { aoEmendar = null; return true; } if (!quais.every((i) => fitas.has(`${R.rodada}:${i}`))) return false; aoEmendar = null; fn(); return true; };
    if (!ver()) { mostrar('espera', { texto: 'chegando as vozes...' }, {}); aoEmendar = ver; }
  }
  // fita i da partida inteira (voto e fim)
  const montagem = (i) => { const f = R.fitas.find((x) => x.i === i); return f && fitas.get(`${f.rodada}:${f.frase}`); };

  /* ---------- telas ---------- */
  function telaSala() {
    const lugares = () => { const l = new Array(B.MAXJ).fill(null); R.jogadores.forEach((j) => { l[j.k] = { nome: j.nome, k: j.k, on: j.on }; }); return l; };
    const link = location.host + '/' + R.codigo; let postos = lugares();
    const d = Object.assign(comum(), { codigo: R.codigo, link, eu: R.eu, min: B.MINJ, max: B.MAXJ, lugares: postos, aviso: null });
    const copiado = () => { t.diz('copiado', true); B.depoisDe(1400, () => t.diz('copiado', false)); };
    const t = mostrar('sala', d, {
      async copiar() {
        const url = location.origin + '/' + R.codigo;
        if (navigator.share) try { return await navigator.share({ title: 'Boca a Boca', url }); } catch (e) { if (e.name === 'AbortError') return; }
        try { await navigator.clipboard.writeText(url); if (R && R.fase === 'sala') copiado(); } catch (e) { /* sem área de transferência */ }
      },
      comecar() { Som.ligar(); Rede.mandar({ t: 'comecar' }); }, tira(k) { if (d.manda && k !== R.eu) Rede.mandar({ t: 'tirar', k }); }, sair: () => sair(),
    });
    const conta = () => { t.diz('conta', postos.filter(Boolean).length); trancar(t.r, '[data-acao=comecar]', postos.filter((j) => j && j.on).length < B.MINJ); };
    const senta = (j, animar) => { t.diz('senta', j.k, j, animar); if (!j.on) t.diz('liga', j.k, false); };
    postos.forEach((j) => { if (j) senta(j, false); }); conta();
    aoMudar = () => {
      const antes = postos; postos = lugares();
      postos.forEach((j, k) => {
        const a = antes[k];
        if (a && (!j || a.nome !== j.nome)) t.diz('sai', k);
        if (j && (!a || a.nome !== j.nome)) senta(j, true); else if (j && a.on !== j.on) t.diz('liga', k, j.on);
      });
      conta();
    };
  }

  async function telaMeus() {
    const c = chave;
    if (!falsa) {
      const sem = (motivo) => B.telaSemMic(motivo, () => { falsa = true; telaMeus(); }, () => sair());
      if (!Som.podeMic()) return sem('seguro');
      if (!Som.micAberto()) {
        mostrar('espera', { texto: 'abrindo o microfone...' }, {});
        try { await Som.abrirMic(); } catch (err) { if (c === chave) sem(B.motivoMic(err)); return; }
        if (c !== chave) { if (!R || R.fase !== 'gravar') Som.fecharMic(); return; }
      }
    }
    const faltam = B.embaralha(R.meus.filter((x) => !x.ok).map((x) => ({ frase: x.frase, pedaco: x.pedaco, txt: x.txt, tom: x.tom, audio: null })));
    const fim = () => { Som.fecharMic(); terminei({ t: 'pronto' }); };
    if (!faltam.length) return fim();
    B.telaGravar({ sala: true, jogador: pessoa(R.eu), pitch: B.PITCH[R.eu], pedacos: faltam, ja: R.meus.length - faltam.length, falsa,
      gravou(x) { const pcm = Som.paraRede(x.audio.amostras, x.audio.sr); gravados.set(`${x.frase}:${x.pedaco}`, pcm); Rede.quadro(x.frase, x.pedaco, pcm); } }, fim);
  }

  function telaAguarde() {
    const quem = () => R.jogadores.filter((j) => j.joga).map((j) => ({ nome: j.nome, k: j.k, on: j.on, pronto: j.pronto || (j.k === R.eu && !!entregue) }));
    const t = mostrar('aguarde', Object.assign(comum(), { motivo: R.fase, jogadores: quem(), eu: R.eu }), { seguir });
    aoMudar = () => t.diz('atualiza', quem());
  }

  function telaFita() {
    const i = R.cursor, c = chave;
    comFitas([i], () => {
      const m = fitas.get(`${R.rodada}:${i}`), cego = R.fase === 'noar';
      const dados = () => {
        const f = R.frases[i];
        return Object.assign(comum(), { rodada: R.rodada, frase: i, total: R.frases.length, cego, texto: cego ? null : f.texto, dur: m.dur,
          pedacos: f.pedacos.map((x, k) => ({ txt: cego ? null : x.txt, tom: x.tom, jogador: pessoa(x.dono), ini: m.marcas[k].ini, fim: m.marcas[k].fim })),
          elenco: [...new Set(f.pedacos.map((x) => x.dono))].map(pessoa), fora: f.fora == null ? null : pessoa(f.fora),
          palpites: cego ? null : f.palpites.map((p) => ({ jogador: pessoa(p.k), palavras: p.palavras, pts: p.pts, mult: p.mult })), botao: B.botaoFita(i, R.frases.length, cego) });
      };
      const texto = R.frases[i].texto; let toque = R.toque, dono = R.dono;
      const f = B.fita(dados(), m, { denovo: () => Rede.mandar({ t: 'tocar' }), proxima: seguir, baixar: () => B.baixar(texto, m) });
      aoMudar = () => {
        if (c !== chave) return;
        if (R.dono !== dono) { dono = R.dono; f.refaz(dados()); }
        if (R.toque !== toque) { toque = R.toque; f.toca(); }
      };
    });
  }

  function telaPalpites() {
    comFitas(R.frases.map((_, i) => i), () => {
      const textos = R.frases.map(() => '');
      B.telaPalpite({ sala: true, jogador: pessoa(R.eu), fitas: R.frases.map((f, i) => ({ m: fitas.get(`${R.rodada}:${i}`), deFora: f.fora === R.eu })), guarda: (k, texto) => { textos[k] = texto; } },
        () => terminei({ t: 'palpites', textos }));
    });
  }

  function telaPlacar() {
    const fim = R.rodada + 1 >= R.rodadas, max = Math.max(1, ...R.pontos.map((p) => p.pontos));
    mostrar('placar', Object.assign(comum(), { rodada: R.rodada, rodadas: R.rodadas, fim, botao: fim ? 'Votação' : 'Rodada ' + (R.rodada + 2),
      linhas: R.pontos.map((p) => ({ jogador: pessoa(p.k), pontos: p.pontos, ganho: p.ganho, frac: p.pontos / max })) }), { seguir });
  }

  function telaVotar() {
    B.telaVoto({ sala: true, jogador: pessoa(R.eu), fitas: R.fitas.map((f) => ({ i: f.i, texto: f.texto, tem: !!montagem(f.i) })), montagem }, (i) => terminei({ t: 'voto', i }));
  }

  function telaFinal() {
    const pontos = R.pontos.length ? R.pontos[0].pontos : 0, topo = R.pontos.filter((p) => p.pontos === pontos), resto = R.pontos.slice(topo.length);
    const lista = R.fitas.map((f) => ({ i: f.i, texto: f.texto, melhor: f.i === R.melhor, votos: R.votos[f.i], tem: !!montagem(f.i) })).sort((a, b) => b.melhor - a.melhor);
    const t = B.final(Object.assign(comum(), { campeoes: topo.length ? topo.map((p) => pessoa(p.k)) : [pessoa(R.eu)], empate: topo.length > 1, pontos,
      resto: resto.map((p) => ({ jogador: pessoa(p.k), pontos: p.pontos })), fitas: lista }), montagem,
    { apagar: () => sair('Áudios apagados.'), denovo() { Som.ligar(); Rede.mandar({ t: 'comecar' }); } });
    aoMudar = () => trancar(t.r, '[data-acao=denovo]', R.jogadores.filter((j) => j.on).length < B.MINJ);
    aoMudar();
  }

  const rede = {
    get retrato() { return R; }, get ligado() { return Rede.ligado; }, cair: () => Rede.cair(),
    get fitas() { return [...fitas].map(([c, m]) => { const [r, f] = c.split(':').map(Number); return { rodada: r, frase: f, dur: m.dur, amostras: m.amostras }; }); },
  };
  return { ERROS, arruma, entrar, larga, chegada, rede };
};
