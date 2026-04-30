import { ControladorBBR } from './controlador/ControladorBBR.js';

document.addEventListener('DOMContentLoaded', () => {
  const app = new ControladorBBR();
  app.inicializar();
});
