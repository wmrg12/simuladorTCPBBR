import { crearModelo, aplicarParametros, paso } from '../modelo/ModeloBBR.js';
import { VistaBBR } from '../vista/VistaBBR.js';

export class ControladorBBR {
  constructor() {
    this.vista = new VistaBBR();
    this.modelo = null;
    this.enEjecucion = false;
    this.eventoPendiente = null;
    this.ultimoLog = 0;
    this.ultimoEvento = '';
    this.tiempoInicio = 0;
    this.ultimoPaso = 0;

    // Bindings
    this.loop = this.loop.bind(this);
  }

  inicializar() {
    this.tiempoInicio = performance.now();
    this.ultimoLog = this.tiempoInicio;
    this.tiempoPausa = this.tiempoInicio;
    this.vista.inicializarGraficas();
    this.modelo = crearModelo(this.vista.leerParametros());

    this.vista.vincularEventos({
      alCambiarParametros: (params) => aplicarParametros(this.modelo, params),
      alReiniciar: () => this.reiniciar(),
      alPausar: () => {
        this.enEjecucion = !this.enEjecucion;

        if (!this.enEjecucion) {
          this.tiempoPausa = performance.now();
        } else {
          const duracionPausa = performance.now() - this.tiempoPausa;
          this.tiempoInicio += duracionPausa;
          this.ultimoLog += duracionPausa;
          if (this.ultimoPaso > 0) this.ultimoPaso += duracionPausa;
        }

        return !this.enEjecucion;
      },
      alInyectarEvento: (ev) => { this.eventoPendiente = ev; }
    });

    requestAnimationFrame(this.loop);
  }

  reiniciar() {
    this.tiempoInicio = performance.now();
    this.ultimoLog = this.tiempoInicio;
    this.ultimoPaso = 0;
    this.tiempoPausa = this.tiempoInicio;
    this.enEjecucion = false;

    this.modelo = crearModelo(this.vista.leerParametros());
    this.vista.limpiarHistorial();
    this.vista.actualizarGraficas();
    this.vista.renderizarLog();
  }

  loop(timestamp) {
    if (!this.tiempoInicio) this.tiempoInicio = timestamp;

    if (this.enEjecucion && this.modelo) {
      if (!this.ultimoPaso) this.ultimoPaso = timestamp;

      if (timestamp - this.ultimoPaso >= 200) {
        const consumido = paso(this.modelo, this.eventoPendiente);

        if (consumido) {
          this.ultimoEvento = consumido;
          this.eventoPendiente = null;
        }

        this.ultimoPaso = timestamp;
      }

      this.modelo.t = (timestamp - this.tiempoInicio) / 1000;
      this.vista.empujarHistorial(this.modelo);

      if (timestamp - this.ultimoLog >= 1000) {
        this.vista.empujarLog(this.modelo, this.ultimoEvento);
        this.ultimoEvento = '';
        this.ultimoLog = timestamp;
        this.vista.renderizarLog();
      }

      this.vista.actualizarGraficas();
      this.vista.renderizarMetricas(this.modelo);
    }

    requestAnimationFrame(this.loop);
  }
}
