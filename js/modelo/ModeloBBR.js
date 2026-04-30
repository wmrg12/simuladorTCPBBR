export const PAQ = 1500;

export const mbpsAbpm = mbps => mbps * 1e6 / 8 / 1000;
export const bpmAmbps = bpm => +(bpm * 8000 / 1e6).toFixed(2);

export function crearModelo(parametros) {
  const bpm = mbpsAbpm(parametros.anchoBandaMbps);
  const bdp = Math.max(4, Math.ceil(bpm * parametros.rttMs / PAQ));

  return {
    t: 0,
    fase: 'ARRANQUE',

    anchoBandaMax: bpm * 0.2,
    retardoPropagacion: parametros.rttMs,

    ventanaAnchoBanda: [],
    rondasArranque: 0,

    ganancias: [1.25, 0.75, 1, 1, 1, 1, 1, 1],
    ciclo: 0,
    temporizadorCiclo: 0,

    ultimaSonda: -200,
    duracionSonda: 0,

    bdp,
    bfer: Math.ceil(bdp * parametros.multBDP),
    bpmRed: bpm,
    parametros,

    enVuelo: 4,
    encolados: 0,
    rttMs: parametros.rttMs,
    rendimientoMbps: 0,

    perdidaPendiente: false,
    picoRtt: 0,
  };
}

export function obtenerGanancia(modelo) {
  if (modelo.fase === 'ARRANQUE') return 2.89;
  if (modelo.fase === 'DRENAR') return 1 / 2.89;
  if (modelo.fase === 'SONDA_RTT') return 1;

  return modelo.ganancias[modelo.ciclo % modelo.ganancias.length];
}

export function avanzarFase(modelo) {
  if (modelo.fase === 'ARRANQUE') {
    modelo.rondasArranque++;

    const bdpEstimado = Math.max(
      4,
      (modelo.anchoBandaMax * modelo.retardoPropagacion) / PAQ
    );

    if (
      modelo.rondasArranque >= 15 &&
      modelo.anchoBandaMax >= 0.9 * modelo.bpmRed &&
      modelo.enVuelo >= bdpEstimado * 1.2
    ) {
      modelo.fase = 'DRENAR';
      modelo.ciclo = 0;
    }

  } else if (modelo.fase === 'DRENAR') {
    if (modelo.enVuelo <= modelo.bdp) {
      modelo.fase = 'SONDA_AB';
      modelo.ciclo = 0;
      modelo.temporizadorCiclo = 0;
    }

  } else if (modelo.fase === 'SONDA_AB') {
    modelo.ciclo++;
    modelo.temporizadorCiclo++;

    if (modelo.temporizadorCiclo - modelo.ultimaSonda > 120) {
      modelo.fase = 'SONDA_RTT';
      modelo.duracionSonda = 0;
      modelo.ultimaSonda = modelo.temporizadorCiclo;
    }

  } else if (modelo.fase === 'SONDA_RTT') {
    modelo.duracionSonda++;

    if (modelo.duracionSonda >= 10) {
      modelo.retardoPropagacion = modelo.parametros.rttMs;
      modelo.fase = 'SONDA_AB';
    }
  }
}

export function paso(modelo, evento) {
  let consumido = null;

  if (evento === 'Perdida') {
    modelo.perdidaPendiente = true;
    consumido = evento;
  }

  if (evento === 'rtt') {
    modelo.picoRtt = 80;
    consumido = evento;
  }

  if (evento === 'ReducirBanda') {
    modelo.bpmRed *= 0.5;
    modelo.parametros = {
      ...modelo.parametros,
      anchoBandaMbps: bpmAmbps(modelo.bpmRed)
    };
    consumido = evento;
  }

  const ganancia = obtenerGanancia(modelo);

  const bdpEstimadoPaq = Math.max(
    4,
    (modelo.anchoBandaMax * modelo.retardoPropagacion) / PAQ
  );

  const cwndObjetivo = Math.max(4, Math.round(bdpEstimadoPaq * ganancia));
  const ventanaCongestion = modelo.fase === 'SONDA_RTT' ? 4 : cwndObjetivo;

  if (modelo.enVuelo < ventanaCongestion) {
    if (modelo.fase === 'ARRANQUE') {
      modelo.enVuelo = Math.min(
        Math.ceil(modelo.enVuelo * 1.15),
        ventanaCongestion
      );
    } else {
      modelo.enVuelo = Math.min(modelo.enVuelo + 2, ventanaCongestion);
    }
  } else {
    if (modelo.fase === 'DRENAR') {
      modelo.enVuelo = Math.max(
        modelo.enVuelo - Math.max(4, Math.floor(modelo.enVuelo * 0.1)),
        ventanaCongestion
      );
    } else {
      modelo.enVuelo = Math.max(modelo.enVuelo - 1, ventanaCongestion);
    }
  }

  const bdpRealPaq = (modelo.bpmRed * modelo.retardoPropagacion) / PAQ;

  modelo.bfer = Math.ceil(bdpRealPaq * modelo.parametros.multBDP);
  modelo.enVuelo = Math.min(modelo.enVuelo, modelo.bfer + bdpRealPaq);

  modelo.encolados = Math.max(0, modelo.enVuelo - bdpRealPaq);

  const retardoCola = modelo.bpmRed > 0
    ? (modelo.encolados * PAQ) / modelo.bpmRed
    : 0;

  let rtt = modelo.parametros.rttMs + retardoCola;

  if (modelo.picoRtt > 0) {
    rtt += modelo.picoRtt;
    modelo.picoRtt -= 8;
  }

  modelo.rttMs = rtt;

  if (rtt < modelo.retardoPropagacion) {
    modelo.retardoPropagacion = rtt;
  }

  let factorPerdida = Math.max(0.70, 1 - modelo.parametros.tasaPerdida);

  if (modelo.perdidaPendiente) {
    factorPerdida *= 0.5;
    modelo.perdidaPendiente = false;
  }

  let rendimientoBpm = Math.min(modelo.anchoBandaMax, modelo.bpmRed) * factorPerdida;

  if (modelo.fase === 'SONDA_RTT') {
    rendimientoBpm = Math.min(
      rendimientoBpm,
      (4 * PAQ) / modelo.retardoPropagacion
    );
  } else if (modelo.fase === 'ARRANQUE') {
    rendimientoBpm = Math.min(modelo.bpmRed, rendimientoBpm * ganancia);
  } else if (modelo.fase === 'SONDA_AB') {
    rendimientoBpm = Math.min(modelo.bpmRed, rendimientoBpm * ganancia);
  }

  const maxRendimientoVentana =
    (modelo.enVuelo * PAQ) / Math.max(1, modelo.rttMs);

  rendimientoBpm = Math.min(rendimientoBpm, maxRendimientoVentana * 1.2);

  rendimientoBpm = Math.max(
    rendimientoBpm,
    (1 * PAQ) / modelo.retardoPropagacion
  );

  modelo.ventanaAnchoBanda.push(rendimientoBpm);

  if (modelo.ventanaAnchoBanda.length > 10) {
    modelo.ventanaAnchoBanda.shift();
  }

  modelo.anchoBandaMax = Math.max(...modelo.ventanaAnchoBanda);

  if (ganancia > 1 && modelo.anchoBandaMax < modelo.bpmRed) {
    modelo.anchoBandaMax = Math.min(modelo.bpmRed, modelo.anchoBandaMax * 1.05);
  }

  modelo.rendimientoMbps = bpmAmbps(rendimientoBpm);

  modelo.bdp = Math.max(
    4,
    Math.ceil((modelo.anchoBandaMax * modelo.retardoPropagacion) / PAQ)
  );

  avanzarFase(modelo);

  return consumido;
}

export function aplicarParametros(modelo, parametros) {
  modelo.parametros = parametros;
  modelo.bpmRed = mbpsAbpm(parametros.anchoBandaMbps);
  modelo.bdp = Math.max(4, Math.ceil((modelo.bpmRed * parametros.rttMs) / PAQ));
  modelo.bfer = Math.ceil(modelo.bdp * parametros.multBDP);
}