import { ordinary, phase } from './fixture.mjs';

const [file, step] = process.argv.slice(2);
const result = step === 'ordinary' ? await ordinary() : await phase(file, step);
console.log(JSON.stringify({step, ...result}));
