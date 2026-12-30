"use strict";

const $ = (id) => document.getElementById(id);

const LINEAS = [
  [0, 1, 2], [3, 4, 5], [6, 7, 8],
  [0, 3, 6], [1, 4, 7], [2, 5, 8],
  [0, 4, 8], [2, 4, 6],
];

const DIBUJOS = {
  X: '<svg viewBox="0 0 100 100" aria-hidden="true"><path d="M14 14 86 86M86 14 14 86"/></svg>',
  O: '<svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="38"/></svg>',
};

const DEMORA_MAQUINA = 500;

/* ---------- Reglas ---------- */

const rival = (ficha) => (ficha === "X" ? "O" : "X");

const libres = (tablero) => tablero.flatMap((c, i) => (c ? [] : [i]));

const conJugada = (tablero, i, ficha) => tablero.map((c, n) => (n === i ? ficha : c));

const lineaGanadora = (tablero) =>
  LINEAS.find(([a, b, c]) => tablero[a] && tablero[a] === tablero[b] && tablero[a] === tablero[c]);

/* ---------- Máquina ---------- */

const alAzar = (lista) => lista[Math.floor(Math.random() * lista.length)];

// Valor del tablero para quien tiene el turno: positivo gana, 0 empata, negativo pierde.
// Las casillas libres suman para preferir ganar rápido y perder lo más tarde posible.
function valorar(tablero, turno) {
  const quedan = libres(tablero);
  if (lineaGanadora(tablero)) return -(quedan.length + 1);
  if (!quedan.length) return 0;
  return Math.max(...quedan.map((i) => valorJugada(tablero, i, turno)));
}

function valorJugada(tablero, i, ficha) {
  return -valorar(conJugada(tablero, i, ficha), rival(ficha));
}

// Casilla con la que esa ficha completaría una línea ya mismo, si hay alguna.
const casillaParaGanar = (tablero, ficha) =>
  libres(tablero).find((i) => lineaGanadora(conJugada(tablero, i, ficha)));

function elegirJugada(tablero, ficha, nivel) {
  const opciones = libres(tablero);
  // En fácil juega al azar. En medio gana o tapa si puede, pero no ve venir una doble amenaza.
  // En difícil nunca pierde.
  if (nivel === "facil") return alAzar(opciones);
  if (nivel === "medio") {
    return casillaParaGanar(tablero, ficha) ?? casillaParaGanar(tablero, rival(ficha)) ?? alAzar(opciones);
  }
  const valores = opciones.map((i) => valorJugada(tablero, i, ficha));
  const mejor = Math.max(...valores);
  return alAzar(opciones.filter((_, n) => valores[n] === mejor));
}

/* ---------- Sonidos ---------- */

// Cada nota: [frecuencia en Hz, cuándo empieza, cuánto dura] (en segundos).
const SONIDOS = {
  X: [[520, 0, 0.12]],
  O: [[350, 0, 0.12]],
  gana: [[523, 0.15, 0.15], [659, 0.27, 0.15], [784, 0.39, 0.15], [1047, 0.51, 0.4]],
  pierde: [[392, 0.15, 0.2], [330, 0.33, 0.2], [262, 0.51, 0.45]],
  empate: [[440, 0.15, 0.15], [440, 0.35, 0.25]],
};
const VOLUMEN = 0.25;

let conSonido = true;
try {
  conSonido = localStorage.getItem("tateti-sonido") !== "no";
} catch {}
let audio; // se crea con el primer toque: antes, el navegador no deja sonar nada

function sonar(nombre) {
  if (!conSonido) return;
  try {
    audio ??= new AudioContext();
    if (audio.state !== "running") audio.resume().catch(() => {});
    for (const [frecuencia, inicio, duracion] of SONIDOS[nombre]) {
      const desde = audio.currentTime + inicio;
      const nota = audio.createOscillator();
      const volumen = audio.createGain();
      nota.type = "triangle";
      nota.frequency.value = frecuencia;
      volumen.gain.setValueAtTime(0, desde);
      volumen.gain.linearRampToValueAtTime(VOLUMEN, desde + 0.01);
      volumen.gain.exponentialRampToValueAtTime(0.001, desde + duracion);
      nota.connect(volumen).connect(audio.destination);
      nota.start(desde);
      nota.stop(desde + duracion);
    }
  } catch {} // sin audio disponible se juega igual, en silencio
}

/* ---------- Estado ---------- */

const NIVELES = ["facil", "medio", "dificil"];

let modo = "maquina";
let nivel = "facil";
// Un marcador para cada nivel contra la máquina y otro para jugar de a dos.
const marcadores = { facil: enCero(), medio: enCero(), dificil: enCero(), dos: enCero() };
leerPartida();
const nombres = leerNombres(); // vacío si el jugador no escribió nada
let tablero;
let turno;
let final; // null mientras se juega; después { ganador, linea }
let espera; // temporizador de la jugada de la máquina

function enCero() {
  return { X: 0, O: 0, empate: 0 };
}

const cualMarcador = () => (modo === "dos" ? "dos" : nivel);
const puntos = () => marcadores[cualMarcador()];

// Se turnan para empezar: X las partidas pares, O las impares.
const quienEmpieza = () => ((puntos().X + puntos().O + puntos().empate) % 2 ? "O" : "X");

const juegaMaquina = () => modo === "maquina" && turno === "O" && !final;

function nuevaPartida() {
  clearTimeout(espera);
  $("papelitos")?.remove();
  tablero = Array(9).fill(null);
  turno = quienEmpieza();
  final = null;
  continuar();
}

function borrarPuntos() {
  marcadores[cualMarcador()] = enCero();
  guardarPartida();
  nuevaPartida();
}

function jugar(i) {
  tablero[i] = turno;
  sonar(turno);
  const linea = lineaGanadora(tablero);
  if (linea || !libres(tablero).length) {
    final = { ganador: linea ? turno : null, linea: linea || [] };
    puntos()[final.ganador || "empate"]++;
    guardarPartida();
    if (!linea) sonar("empate");
    else if (modo === "maquina" && turno === "O") sonar("pierde");
    else {
      sonar("gana");
      tirarPapelitos();
    }
  } else {
    turno = rival(turno);
  }
  continuar();
}

function continuar() {
  dibujar();
  if (juegaMaquina()) {
    espera = setTimeout(() => jugar(elegirJugada(tablero, "O", nivel)), DEMORA_MAQUINA);
  }
}

/* ---------- Nombres guardados ---------- */

// Si el navegador no deja guardar, el juego sigue igual: solo no recuerda los nombres.
function leerNombres() {
  try {
    return { X: localStorage.getItem("tateti-x") || "", O: localStorage.getItem("tateti-o") || "" };
  } catch {
    return { X: "", O: "" };
  }
}

function guardarNombre(ficha, nombre) {
  nombres[ficha] = nombre;
  try {
    localStorage.setItem(`tateti-${ficha.toLowerCase()}`, nombre);
  } catch {}
}

/* ---------- Puntos y opciones guardados ---------- */

function guardarPartida() {
  try {
    localStorage.setItem("tateti-partida", JSON.stringify({ modo, nivel, marcadores }));
  } catch {}
}

// Se toma solo lo que tenga sentido, por si lo guardado está roto.
function leerPartida() {
  try {
    const guardado = JSON.parse(localStorage.getItem("tateti-partida")) || {};
    if (guardado.modo === "dos") modo = "dos";
    if (NIVELES.includes(guardado.nivel)) nivel = guardado.nivel;
    for (const [cual, marcador] of Object.entries(marcadores)) {
      for (const clave of Object.keys(marcador)) {
        const valor = guardado.marcadores?.[cual]?.[clave];
        if (Number.isSafeInteger(valor) && valor > 0) marcador[clave] = valor;
      }
    }
  } catch {}
}

/* ---------- Festejo ---------- */

const PAPELITOS = 60;
const entre = (desde, hasta) => desde + Math.random() * (hasta - desde);

function tirarPapelitos() {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const capa = document.createElement("div");
  capa.id = "papelitos";
  capa.setAttribute("aria-hidden", "true");
  for (let n = 0; n < PAPELITOS; n++) {
    const papelito = document.createElement("i");
    papelito.style.cssText = `
      left: ${entre(0, 100)}%;
      --color: var(--papelito-${(n % 4) + 1});
      --corrida: ${entre(-80, 80)}px;
      --giro: ${entre(-900, 900)}deg;
      animation-duration: ${entre(1.6, 3)}s;
      animation-delay: ${entre(0.3, 0.9)}s;`;
    capa.append(papelito);
  }
  document.body.append(capa);
  Promise.allSettled(capa.getAnimations({ subtree: true }).map((a) => a.finished)).then(() => capa.remove());
}

// Va del centro de la primera casilla al de la última, un poco más largo de cada lado.
function trazoTacha([desde, , hasta]) {
  const centro = (i) => [(i % 3) * 100 + 50, Math.floor(i / 3) * 100 + 50];
  const [x1, y1] = centro(desde);
  const [x2, y2] = centro(hasta);
  const dx = Math.sign(x2 - x1) * 30;
  const dy = Math.sign(y2 - y1) * 30;
  return `M${x1 - dx} ${y1 - dy}L${x2 + dx} ${y2 + dy}`;
}

/* ---------- Pantalla ---------- */


const celdas = Array.from({ length: 9 }, (_, i) => {
  const celda = document.createElement("button");
  celda.type = "button";
  celda.addEventListener("click", () => {
    if (!final && !tablero[i] && !juegaMaquina()) jugar(i);
  });
  $("tablero").append(celda);
  return celda;
});

function textoMensaje() {
  if (final && !final.ganador) return "¡Empate!";
  const ficha = final ? final.ganador : turno;

  if (modo === "maquina") {
    if (ficha === "O") return final ? "Ganó la máquina" : "Piensa la máquina…";
    const coma = nombres.X && `, ${nombres.X}`;
    return final ? `¡Ganaste${coma}!` : `Tu turno${coma}`;
  }

  // Con la ficha al lado del nombre se sabe siempre quién juega con qué.
  const quien = nombres[ficha] ? `${nombres[ficha]} (${ficha})` : ficha;
  return final ? `¡Ganó ${quien}!` : `Turno de ${quien}`;
}

function dibujar() {
  celdas.forEach((celda, i) => {
    const ficha = tablero[i];
    // Solo se redibuja la ficha si cambió, para no repetir la animación.
    if (celda.dataset.ficha !== (ficha || "")) {
      celda.dataset.ficha = ficha || "";
      celda.innerHTML = ficha ? DIBUJOS[ficha] : "";
    }
    celda.className = "celda";
    if (ficha) celda.classList.add(ficha.toLowerCase());
    if (final?.linea.includes(i)) celda.classList.add("ganadora");
    celda.setAttribute("aria-disabled", Boolean(ficha || final || juegaMaquina()));
    celda.setAttribute("aria-label", `Fila ${Math.floor(i / 3) + 1}, columna ${(i % 3) + 1}: ${ficha || "libre"}`);
  });

  const hayLinea = Boolean(final?.linea.length);
  if (hayLinea) $("tacha").firstElementChild.setAttribute("d", trazoTacha(final.linea));
  $("tacha").toggleAttribute("hidden", !hayLinea);

  $("mensaje").textContent = textoMensaje();
  $("nombre-x").placeholder = modo === "maquina" ? "Tu nombre" : "Jugador X";
  $("nombre-o").placeholder = "Jugador O";
  $("nombre-o").hidden = modo === "maquina";
  $("nombre-maquina").hidden = modo !== "maquina";
  $("puntos-x").textContent = puntos().X;
  $("puntos-o").textContent = puntos().O;
  $("puntos-empate").textContent = puntos().empate;
  $("dificultad").hidden = modo !== "maquina";
  document.querySelectorAll("[data-modo]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.modo === modo));
  document.querySelectorAll("[data-nivel]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.nivel === nivel));
}

document.querySelectorAll("[data-modo]").forEach((b) =>
  b.addEventListener("click", () => {
    if (b.dataset.modo === modo) return;
    modo = b.dataset.modo;
    guardarPartida();
    nuevaPartida();
  }));

document.querySelectorAll("[data-nivel]").forEach((b) =>
  b.addEventListener("click", () => {
    if (b.dataset.nivel === nivel) return;
    nivel = b.dataset.nivel;
    guardarPartida();
    nuevaPartida();
  }));

for (const ficha of ["X", "O"]) {
  const campo = $(`nombre-${ficha.toLowerCase()}`);
  campo.value = nombres[ficha];
  campo.addEventListener("change", () => {
    campo.value = campo.value.trim();
    guardarNombre(ficha, campo.value);
    dibujar();
  });
  campo.addEventListener("keydown", (e) => {
    if (e.key === "Enter") campo.blur();
  });
}

const raiz = document.documentElement;
const botonesEstilo = document.querySelectorAll("[data-elegir]");

function marcarEstilo() {
  botonesEstilo.forEach((b) => b.setAttribute("aria-pressed", b.dataset.elegir === raiz.dataset.estilo));
  // La barra del celular toma el color del fondo.
  const fondo = getComputedStyle(raiz).getPropertyValue("--fondo").trim();
  if (fondo) document.querySelector('meta[name="theme-color"]').content = fondo;
}

botonesEstilo.forEach((b) =>
  b.addEventListener("click", () => {
    raiz.dataset.estilo = b.dataset.elegir;
    try {
      localStorage.setItem("tateti-estilo", b.dataset.elegir);
    } catch {}
    marcarEstilo();
  }));
marcarEstilo();

function marcarSonido() {
  $("sonido").setAttribute("aria-pressed", conSonido);
}

$("sonido").addEventListener("click", () => {
  conSonido = !conSonido;
  try {
    localStorage.setItem("tateti-sonido", conSonido ? "si" : "no");
  } catch {}
  // Al silenciar se corta también lo que esté sonando.
  if (!conSonido) {
    audio?.close();
    audio = undefined;
  }
  sonar("X"); // al activarlo, una muestra
  marcarSonido();
});
marcarSonido();

$("nueva").addEventListener("click", nuevaPartida);
$("borrar").addEventListener("click", borrarPuntos);

nuevaPartida();

// Para jugar sin internet. Abriendo el archivo directo no hace falta (ni se puede).
if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
  navigator.serviceWorker.register("sin-internet.js").catch(() => {});
}
