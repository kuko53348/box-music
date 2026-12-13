# Visual parity check: screenshot + canvas pixel diff

What: to compare a port route against a reference (`docs/img/*.jpg`), screenshot the route at the reference size (540×1104) with puppeteer and diff the PNG against the reference inside the page (load both as data URLs into a canvas, count pixels whose RGB sum differs by more than 30).

Why: no image viewer is available to the agent, and the diff must run in the browser (no image library in the project).

How to apply: route → reference pairs: `/`→01-inicio, `/radio`→09-radio-en-vivo, `/biblioteca`→07-biblioteca, `/buscar?q=salsa`→06-buscar, `/radio/globo`→10-globo, `/radio/mundo`→11-explorar-el-mundo. High diff % is expected while the port lacks the data the references show.
