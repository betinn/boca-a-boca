/* Telas de reserva, sem tema: entram quando a pele não traz "inicio" ou "aguarde". Estilo em nucleo/base.css, ganchos do contrato. */
(function () {
  'use strict';
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  window.Reserva = {
    inicio(r, d) {
      r.classList.add('reserva');
      r.innerHTML = `<h1>Boca a Boca</h1><p class="aviso" role="status">${esc(d.aviso || '')}</p>
        <form data-form="sala"><input name="nome" maxlength="9" placeholder="nome" autocomplete="off" aria-label="Nome" value="${esc(d.nome)}">
          <input name="codigo" maxlength="9" placeholder="código" autocomplete="off" autocapitalize="characters" aria-label="Código da sala" value="${esc(d.codigo || '')}"${d.codigo ? '' : ' hidden'}>
          <button type="submit">${d.codigo ? 'Entrar' : 'Criar sala'}</button></form>
        ${d.codigo ? '' : '<button type="button" data-acao="com-codigo">Tenho um código</button>'}
        <p><button type="button" data-acao="local">Um celular só</button><button type="button" data-acao="demo">Demonstração</button></p>
        <p>${d.temas.map((t) => `<button type="button" data-tema-id="${esc(t.id)}">${esc(t.nome)}</button>`).join('')}<button type="button" data-modo-id="claro">claro</button><button type="button" data-modo-id="escuro">escuro</button></p>`;
      const enviar = r.querySelector('[type=submit]'), campo = r.querySelector('[name=codigo]'), com = r.querySelector('[data-acao=com-codigo]');
      return {
        codigo(sim) { campo.hidden = !sim; enviar.textContent = sim ? 'Entrar' : 'Criar sala'; if (com) com.hidden = sim; },
        ocupado(sim) { enviar.disabled = sim; },
        erro(texto) { r.querySelector('.aviso').textContent = texto; },
      };
    },
    aguarde(r, d) {
      r.classList.add('reserva');
      const lista = (js) => js.map((j) => `<li>${esc(j.nome)}: ${j.pronto ? 'pronto' : j.on ? 'falta' : 'caiu'}</li>`).join('');
      r.innerHTML = `<h1>Esperando</h1><ul>${lista(d.jogadores)}</ul>${d.manda ? '<button type="button" data-acao="seguir">Seguir sem esperar</button>' : ''}`;
      return { atualiza(js) { r.querySelector('ul').innerHTML = lista(js); } };
    },
  };
})();
