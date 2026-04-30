import { bpmAmbps } from '../modelo/ModeloBBR.js';

const CGRILLA = 'rgba(0,0,0,0.05)', CMARCA = '#b8ada6';
const MAX_PUNTOS = 250;
const MAX_LOG = 150;
const COLORES_FASE = { ARRANQUE: '#f0a04b', DRENAR: '#52b788', SONDA_AB: '#6aabdc', SONDA_RTT: '#a093d8' };

export class VistaBBR {
  constructor() {
    this.$ = id => document.getElementById(id);
    this.historial = { l: [], bw: [], tput: [], rtt: [], rttm: [] };
    this.filasLog = [];
    this.graficaBw = null;
    this.graficaRtt = null;
  }

  inicializarGraficas() {
    this.graficaBw = this.crearGraficaBw(this.$('grafica-ab'));
    this.graficaRtt = this.crearGraficaRtt(this.$('grafica-rtt'));
  }

  limpiarHistorial() {
    Object.keys(this.historial).forEach(k => this.historial[k].length = 0);
    this.filasLog.length = 0;
  }

  empujarHistorial(modelo) {
    const hist = this.historial;
    if (hist.l.length >= MAX_PUNTOS) {
      hist.l.shift(); hist.bw.shift(); hist.tput.shift(); hist.rtt.shift(); hist.rttm.shift();
    }
    hist.l.push(modelo.t);
    hist.bw.push(bpmAmbps(modelo.anchoBandaMax));
    hist.tput.push(modelo.rendimientoMbps);
    hist.rtt.push(+modelo.rttMs.toFixed(1));
    hist.rttm.push(+modelo.retardoPropagacion.toFixed(1));
  }

  actualizarGraficas() {
    if (this.graficaBw) this.graficaBw.update('none');
    if (this.graficaRtt) this.graficaRtt.update('none');
  }

  renderizarMetricas(modelo) {
    ['ARRANQUE', 'DRENAR', 'SONDA_AB', 'SONDA_RTT'].forEach(fase => {
      const el = this.$('pildora-' + fase);
      if (el) el.classList.toggle('off', fase !== modelo.fase);
    });
  }

  crearGraficaBw(canvas) {
    return new Chart(canvas.getContext('2d'), {
      type: 'line',
      data: {
        labels: this.historial.l, datasets: [
          { data: this.historial.bw, borderColor: '#6aabdc', borderWidth: 1.5, pointRadius: 0, tension: 0.3, fill: false },
          { data: this.historial.tput, borderColor: '#f0a04b', borderWidth: 1, pointRadius: 0, tension: 0.3, fill: false, borderDash: [4, 3] },
        ]
      },
      options: {
        responsive: true, maintainAspectRatio: false, animation: false,
        plugins: { legend: { display: false }, tooltip: { mode: 'index', intersect: false } },
        scales: {
          x: { display: false },
          y: {
            ticks: { font: { size: 10 }, color: CMARCA }, grid: { color: CGRILLA },
            title: { display: true, text: 'Mbps', font: { size: 10 }, color: CMARCA }
          }
        }
      },
    });
  }

  crearGraficaRtt(canvas) {
    return new Chart(canvas.getContext('2d'), {
      type: 'line',
      data: {
        labels: this.historial.l, datasets: [
          { data: this.historial.rtt, borderColor: '#a093d8', borderWidth: 1.5, pointRadius: 0, tension: 0.3, fill: { target: 'origin', above: 'rgba(160,147,216,0.07)' } },
          { data: this.historial.rttm, borderColor: '#52b788', borderWidth: 1, pointRadius: 0, tension: 0.3, fill: false, borderDash: [4, 3] },
        ]
      },
      options: {
        responsive: true, maintainAspectRatio: false, animation: false,
        plugins: { legend: { display: false }, tooltip: { mode: 'index', intersect: false } },
        scales: {
          x: { display: false },
          y: {
            ticks: { font: { size: 10 }, color: CMARCA }, grid: { color: CGRILLA },
            title: { display: true, text: 'ms', font: { size: 10 }, color: CMARCA }
          }
        }
      },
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

  limpiarLogUI() {
    this.filasLog.length = 0;
    this.renderizarLog();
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

    this.$('btn-limpiar-log').addEventListener('click', () => this.limpiarLogUI());
  }
}
