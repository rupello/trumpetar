import { spell } from '../music/notes';

const CLEF = '\ue050';
const NOTE = '\ue0a2';
const ACCIDENTAL = { '': '', '#': '\ue262', b: '\ue260' };
const GAP = 10; // distance between staff lines
const BOTTOM = 70; // y of the E4 line
const X = 84;

const line = (x1: number, x2: number, y: number) => `<line x1="${x1}" x2="${x2}" y1="${y}" y2="${y}"/>`;

/** Draws the written note on a treble staff. */
export function drawScore(svg: SVGSVGElement, midi: number, sounding: boolean) {
  const { staffStep, accidental } = spell(midi);
  const y = BOTTOM - (staffStep * GAP) / 2;
  let lines = '';
  for (let i = 0; i < 5; i++) lines += line(6, 124, BOTTOM - i * GAP);
  for (let s = -2; s >= staffStep; s -= 2) lines += line(X - 5, X + 17, BOTTOM - (s * GAP) / 2);
  for (let s = 10; s <= staffStep; s += 2) lines += line(X - 5, X + 17, BOTTOM - (s * GAP) / 2);
  svg.innerHTML = `<g class="staff">${lines}</g>
    <text x="10" y="${BOTTOM - GAP}">${CLEF}</text>
    <g class="note${sounding ? ' on' : ''}">
      <text x="${X - 14}" y="${y}">${ACCIDENTAL[accidental]}</text><text x="${X}" y="${y}">${NOTE}</text>
    </g>`;
}
