/* Cliente do servidor de salas (servidor/PROTOCOLO.md): conexão, volta depois de queda e quadros de áudio.
   Não sabe nada de tela. Quem usa passa um ouvinte { sala(retrato, nova), audio(frase, pedaco, bytes), erro(cod), caiu() }. */
(function () {
  'use strict';
  const ESPERAS = [300, 1000, 2000, 4000, 8000], PRAZO = 8000; // entre tentativas de volta, e para o servidor responder à entrada
  let id = null, ws = null, ouvinte = null, sala = null, tentativa = 0, relogio = 0, ligado = false;

  // segredo do aparelho: é o que deixa voltar para o mesmo lugar
  function meuId() {
    if (id) return id;
    try { id = localStorage.getItem('bb-id'); } catch (e) { /* sem armazenamento */ }
    if (!/^[0-9a-f]{32}$/.test(id || '')) {
      id = Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');
      try { localStorage.setItem('bb-id', id); } catch (e) { /* vale só enquanto a página viver */ }
    }
    return id;
  }
  // ?servidor= só aceita o próprio computador: um link não pode desviar as vozes para outro lugar
  function endereco() {
    try {
      const u = new URL(new URLSearchParams(location.search).get('servidor'));
      if (/^wss?:$/.test(u.protocol) && ['localhost', '127.0.0.1', '[::1]'].includes(u.hostname)) return u.href;
    } catch (e) { /* sem servidor de teste */ }
    return (location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/ws';
  }

  function solta() { clearTimeout(relogio); const s = ws; ws = null; ligado = false; return s; }
  function abre(primeira) {
    clearTimeout(relogio);
    const s = ws = new WebSocket(endereco()); let nova = true;
    const prazo = setTimeout(() => { if (s === ws) caiu(); }, PRAZO);
    s.binaryType = 'arraybuffer';
    s.onopen = () => { if (s === ws) s.send(JSON.stringify(primeira)); };
    s.onmessage = (ev) => {
      if (s !== ws) return;
      if (typeof ev.data !== 'string') { const b = new Uint8Array(ev.data); if (b[0] === 1 && b.length > 3) ouvinte.audio(b[1], b[2], ev.data.slice(3)); return; }
      const m = JSON.parse(ev.data);
      if (m.t === 'erro') { clearTimeout(prazo); solta(); sala = null; s.close(); ouvinte.erro(m.cod); }
      if (m.t === 'sala') { clearTimeout(prazo); const foi = nova; nova = false; ligado = true; tentativa = 0; sala = m.codigo; ouvinte.sala(m, foi); }
    };
    s.onclose = () => { clearTimeout(prazo); if (s === ws) caiu(); };
  }
  // sem "erro" do servidor é queda: volta sozinho, com espera crescente. Quem nem chegou a entrar recebe o aviso.
  function caiu() {
    const s = solta(); if (s) s.close();
    if (!sala) return ouvinte.erro('sem_servidor');
    ouvinte.caiu();
    relogio = setTimeout(volta, ESPERAS[Math.min(tentativa++, ESPERAS.length - 1)] * (0.8 + Math.random() * 0.4));
  }
  const volta = () => abre({ t: 'entrar', sala, id: meuId(), nome: '' });
  const jaVolta = () => { if (sala && !ws) { tentativa = 0; volta(); } };
  window.addEventListener('online', jaVolta);
  window.addEventListener('offline', () => { if (sala && ws) caiu(); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) jaVolta(); });

  window.Rede = {
    get ligado() { return ligado; },
    criar(nome, o) { Rede.sair(); ouvinte = o; abre({ t: 'criar', id: meuId(), nome }); },
    entrar(codigo, nome, o) { Rede.sair(); ouvinte = o; abre({ t: 'entrar', sala: codigo, id: meuId(), nome }); },
    // falso se não há ligação: quem chama manda de novo no primeiro retrato da volta
    mandar(m) { if (!ligado) return false; ws.send(JSON.stringify(m)); return true; },
    quadro(frase, pedaco, pcm) {
      if (!ligado) return false;
      const q = new Uint8Array(3 + pcm.byteLength); q.set([1, frase, pedaco]); q.set(new Uint8Array(pcm), 3); ws.send(q); return true;
    },
    sair() { Rede.mandar({ t: 'sair' }); sala = null; const s = solta(); if (s) s.close(); },
    cair() { if (sala && ws) caiu(); }, // para os testes: derruba a ligação como se a rede tivesse caído
  };
})();
