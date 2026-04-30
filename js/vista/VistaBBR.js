import { bpmAmbps } from '../modelo/ModeloBBR.js';

const MAX_LOG = 150;
const COLORES_FASE = { ARRANQUE: '#f0a04b', DRENAR: '#52b788', SONDA_AB: '#6aabdc', SONDA_RTT: '#a093d8' };

export class VistaBBR {
  constructor() {
    this.$ = id => document.getElementById(id);
    this.filasLog = [];
  }

  limpiarHistorial() {
    this.filasLog.length = 0;
  }

  renderizarMetricas(modelo) {
    ['ARRANQUE', 'DRENAR', 'SONDA_AB', 'SONDA_RTT'].forEach(fase => {
      const el = this.$('pildora-' + fase);
      if (el) el.classList.toggle('off', fase !== modelo.fase);
    });
  }

  empujarLog(modelo, evento) {
    if (this.filasLog.length >= MAX_LOG) this.filasLog.shift();
    this.filasLog.push({
      t: Math.floor(modelo.t) + 's', fase: modelo.fase,
      bw: bpmAmbps(modelo.anchoBandaMax), rtt: modelo.rttMs.toFixed(1),
      fly: modelo.enVuelo, tput: modelo.rendimientoMbps.toFixed(2), ev: evento || ''
    });
  }

  renderizarLog() {
    const tbody = this.$('cuerpo-log');
    const frag = document.createDocumentFragment();
    for (let i = 0; i < this.filasLog.length; i++) {
      const r = this.filasLog[i];
      const tr = document.createElement('tr');
      if (i === this.filasLog.length - 1) tr.className = 'td-nuevo';
      tr.innerHTML =
        `<td>${r.t}</td>` +
        `<td style="color:${COLORES_FASE[r.fase]};font-weight:700">${r.fase}</td>` +
        `<td>${r.bw} <small style="color:var(--texto3)">Mbps</small></td>` +
        `<td>${r.rtt} <small style="color:var(--texto3)">ms</small></td>` +
        `<td>${r.fly}</td>` +
        `<td>${r.tput} <small style="color:var(--texto3)">Mbps</small></td>` +
        `<td class="${r.ev ? 'td-ev' : ''}">${r.ev}</td>`;
      frag.appendChild(tr);
    }
    tbody.innerHTML = '';
    tbody.appendChild(frag);

    const scrollContainer = tbody.parentElement.parentElement;
    if (scrollContainer) {
      scrollContainer.scrollTop = scrollContainer.scrollHeight;
    }
  }

  leerParametros() {
    return {
      anchoBandaMbps: +this.$('deslizador-ab').value,
      rttMs: +this.$('deslizador-rtt').value,
      multBDP: +this.$('deslizador-bfer').value,
      tasaPerdida: +this.$('deslizador-perdida').value / 100,
    };
  }

  vincularEventos(manejadores) {
    const { alCambiarParametros, alReiniciar, alPausar, alInyectarEvento } = manejadores;

    [['deslizador-ab', 'v-ab', v => v + ' Mbps'], ['deslizador-rtt', 'v-rtt', v => v + ' ms'],
    ['deslizador-bfer', 'v-bfer', v => (+v).toFixed(1) + ' × BDP'], ['deslizador-perdida', 'v-perdida', v => (+v).toFixed(1) + '%']]
      .forEach(([id, out, fmt]) => {
        const input = this.$(id);
        const output = this.$(out);
        input.addEventListener('input', () => {
          output.textContent = fmt(input.value);
          alCambiarParametros(this.leerParametros());
        });
      });

    this.$('btn-reiniciar').addEventListener('click', () => {
      alReiniciar();
      this.$('btn-pausar').textContent = 'Reanudar';
    });

    this.$('btn-pausar').addEventListener('click', () => {
      const pausado = alPausar();
      this.$('btn-pausar').textContent = pausado ? 'Reanudar' : 'Pausar';
    });

    [
      { id: 'perdida', valor: 'Perdida' },
      { id: 'rtt', valor: 'rtt' },
      { id: 'ab', valor: 'ReducirBanda' }
    ].forEach(ev => {
      this.$('btn-' + ev.id).addEventListener('click', () => alInyectarEvento(ev.valor));
    });
  }
}
