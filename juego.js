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

const NOMBRES = {
  maquina: { X: "Vos (X)", O: "Máquina (O)" },
  dos: { X: "Jugador X", O: "Jugador O" },
};

const MENSAJES = {
  maquina: {
    turno: { X: "Tu turno", O: "Piensa la máquina…" },
    gana: { X: "¡Ganaste!", O: "Ganó la máquina" },
  },
  dos: {
    turno: { X: "Turno de X", O: "Turno de O" },
    gana: { X: "¡Ganó X!", O: "¡Ganó O!" },
  },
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

/* ---------- Estado ---------- */

let modo = "maquina";
let nivel = "facil";
let empieza = "X";
let puntos;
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
  const linea = lineaGanadora(tablero);
  if (linea || !libres(tablero).length) {
    final = { ganador: linea ? turno : null, linea: linea || [] };
    puntos[final.ganador || "empate"]++;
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
  if (!final) return MENSAJES[modo].turno[turno];
  return final.ganador ? MENSAJES[modo].gana[final.ganador] : "¡Empate!";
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
  $("nombre-x").textContent = NOMBRES[modo].X;
  $("nombre-o").textContent = NOMBRES[modo].O;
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

$("nueva").addEventListener("click", nuevaPartida);
$("borrar").addEventListener("click", reiniciarTodo);

reiniciarTodo();
