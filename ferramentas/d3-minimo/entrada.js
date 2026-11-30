// Bundle mínimo do d3 usado pelos gráficos (js/charts.js). Para refazer:
//   cd ferramentas/d3-minimo && npm install && npm run build   (gera ../../lib/d3.min.js)
import { select, pointer } from 'd3-selection';
import { scaleBand, scaleLinear, scalePoint } from 'd3-scale';
import { arc, area, curveMonotoneX, line, pie } from 'd3-shape';
import { max, min, sum } from 'd3-array';
window.d3 = { select, pointer, scaleBand, scaleLinear, scalePoint, arc, area, curveMonotoneX, line, pie, max, min, sum };
