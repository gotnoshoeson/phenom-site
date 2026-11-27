// p5 2.x, assembled from its modules so the bundle skips WebGL, type and the
// friendly-error system. Every sketch runs in instance mode on a 2D canvas.
import p5 from 'p5/core';
import shape from 'p5/shape';
import color from 'p5/color';
import math from 'p5/math';
import image from 'p5/image';
import events from 'p5/events';
import utilities from 'p5/utilities';
// resizeCanvas() and setup() call into the accessibility module, so it is required
import accessibility from 'p5/accessibility';

shape(p5);
color(p5);
math(p5);
image(p5);
events(p5);
utilities(p5);
accessibility(p5);

export default p5;
