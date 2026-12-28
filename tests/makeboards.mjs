// node makeboards.mjs COUNT SEED > boards.json   boards of 5x5 to 9x9 and a few that are not square
import { rng, randomBoard } from './boards.mjs';
const rand = rng(+process.argv[3]);
const shapes = [[5, 5], [6, 6], [7, 7], [8, 8], [9, 9], [6, 7], [8, 6]];
console.log(JSON.stringify(Array.from({ length: +process.argv[2] }, (_, i) => {
  const b = randomBoard(...shapes[i % shapes.length], rand);
  return { ...b.board, answer: b.path };
})));
