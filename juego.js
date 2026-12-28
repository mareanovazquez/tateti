"use strict";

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
  const siguiente = tablero.slice();
  siguiente[i] = ficha;
  return -valorar(siguiente, rival(ficha));
}

function elegirJugada(tablero, ficha, nivel) {
  const opciones = libres(tablero);
  // En fácil juega al azar; en difícil nunca pierde.
  if (nivel === "facil") return alAzar(opciones);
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

let modo = "maquina";
let nivel = "facil";
let empieza = "X";
let puntos;
const nombres = leerNombres(); // vacío si el jugador no escribió nada
let tablero;
let turno;
let final; // null mientras se juega; después { ganador, linea }
let espera; // temporizador de la jugada de la máquina

const juegaMaquina = () => modo === "maquina" && turno === "O" && !final;

function nuevaPartida() {
  clearTimeout(espera);
  tablero = Array(9).fill(null);
  turno = empieza;
  final = null;
  continuar();
}

function reiniciarTodo() {
  puntos = { X: 0, O: 0, empate: 0 };
  empieza = "X";
  nuevaPartida();
}

function jugar(i) {
  tablero[i] = turno;
  sonar(turno);
  const linea = lineaGanadora(tablero);
  if (linea || !libres(tablero).length) {
    final = { ganador: linea ? turno : null, linea: linea || [] };
    puntos[final.ganador || "empate"]++;
    if (!linea) sonar("empate");
    else sonar(modo === "maquina" && turno === "O" ? "pierde" : "gana");
    empieza = rival(empieza); // la próxima la empieza el otro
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

/* ---------- Pantalla ---------- */

const $ = (id) => document.getElementById(id);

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

  $("mensaje").textContent = textoMensaje();
  $("nombre-x").placeholder = modo === "maquina" ? "Tu nombre" : "Jugador X";
  $("nombre-o").placeholder = "Jugador O";
  $("nombre-o").hidden = modo === "maquina";
  $("nombre-maquina").hidden = modo !== "maquina";
  $("puntos-x").textContent = puntos.X;
  $("puntos-o").textContent = puntos.O;
  $("puntos-empate").textContent = puntos.empate;
  $("dificultad").hidden = modo !== "maquina";
  document.querySelectorAll("[data-modo]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.modo === modo));
  document.querySelectorAll("[data-nivel]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.nivel === nivel));
}

document.querySelectorAll("[data-modo]").forEach((b) =>
  b.addEventListener("click", () => {
    if (b.dataset.modo === modo) return;
    modo = b.dataset.modo;
    reiniciarTodo();
  }));

document.querySelectorAll("[data-nivel]").forEach((b) =>
  b.addEventListener("click", () => {
    if (b.dataset.nivel === nivel) return;
    nivel = b.dataset.nivel;
    reiniciarTodo();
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
$("borrar").addEventListener("click", reiniciarTodo);

reiniciarTodo();
