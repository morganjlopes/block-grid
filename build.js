const fs = require('fs'), read = (f) => fs.readFileSync(`${__dirname}/${f}`, 'utf8');
fs.writeFileSync(`${__dirname}/index.html`, read('template.html').replace('/*SIM*/', () => read('sim.js')).replace('/*DATA*/', () => read('results.json')));
