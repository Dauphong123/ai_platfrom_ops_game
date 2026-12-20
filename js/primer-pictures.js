(function (root) {
  'use strict';
  var AIPE = (root.AIPE = root.AIPE || {});

  // F25 Primer pictures: inline SVG drawn from how many practice tasks are done, so the picture
  // changes after every command. Colors come from the .pp-* classes in styles.css (both themes).
  // A part's state is 'off' (not there yet), 'on' (there), 'now' (just changed) or 'bad' (broken).
  var WIDTH = 640;
  var HEIGHT = 250;

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function text(x, y, str, cls) {
    return '<text x="' + x + '" y="' + y + '" class="pp-text ' + (cls || '') + '">' + esc(str) + '</text>';
  }

  function mid(x, y, str, cls) {
    return text(x, y, str, 'pp-mid ' + (cls || ''));
  }

  function frame(x, y, w, h, state) {
    return '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" rx="8" class="pp-box is-' + state + '"/>';
  }

  // A labelled box: bold title with an optional small second line, both centered.
  function box(x, y, w, h, title, sub, state) {
    var cx = x + w / 2;
    var cy = y + h / 2;
    return frame(x, y, w, h, state) +
      mid(cx, sub ? cy - 3 : cy + 5, title, 'pp-strong') +
      (sub ? mid(cx, cy + 15, sub, 'pp-small') : '');
  }

  // Straight arrow whose head is drawn by hand, so the SVG needs no shared marker ids.
  function arrow(x1, y1, x2, y2, state) {
    var angle = Math.atan2(y2 - y1, x2 - x1);
    var headPoint = function (turn) {
      return Math.round(x2 - 10 * Math.cos(angle + turn)) + ' ' + Math.round(y2 - 10 * Math.sin(angle + turn));
    };
    return '<path d="M' + x1 + ' ' + y1 + ' L' + x2 + ' ' + y2 + ' M' + headPoint(0.5) + ' L' + x2 + ' ' + y2 + ' L' + headPoint(-0.5) +
      '" class="pp-line is-' + state + '"/>';
  }

  function line(x1, y1, x2, y2, state) {
    return '<path d="M' + x1 + ' ' + y1 + ' L' + x2 + ' ' + y2 + '" class="pp-line is-' + state + '"/>';
  }

  // State of a part that appears when task number `at` (1-based) is done.
  function since(done, at) {
    return done < at ? 'off' : done === at ? 'now' : 'on';
  }

  function drawTerminal(done) {
    var inKestrel = done === 3 || done === 4;
    var listed = done >= 2;
    var out = box(30, 20, 190, 50, done >= 1 ? '/home/you' : 'Some folder', done >= 1 ? 'your home folder' : 'which one?', inKestrel ? 'on' : 'now');
    if (listed) {
      out += line(180, 70, 180, 115, 'on') + line(180, 92, 345, 92, 'on') + line(345, 92, 345, 115, 'on') +
        box(30, 115, 190, 50, 'kestrel/', 'a folder', inKestrel ? 'now' : 'on') +
        box(260, 115, 170, 50, 'notes.txt', 'a file', 'on');
    }
    if (done >= 3) {
      out += line(125, 165, 125, 190, 'on') + box(30, 190, 190, 50, 'README.txt', 'a file', done === 4 ? 'now' : 'on');
    }
    if (done >= 4) {
      out += arrow(220, 215, 255, 215, 'on') + frame(260, 180, 350, 60, 'on') +
        text(274, 206, 'Kestrel AI - our chat assistant platform.', 'pp-small') +
        text(274, 226, 'This folder will hold our code...', 'pp-small');
    }
    if (inKestrel) out += text(30, 108, 'YOU ARE HERE', 'pp-here');
    else if (done >= 1) out += arrow(345, 45, 225, 45, 'now') + text(355, 50, 'YOU ARE HERE', 'pp-here');
    return out;
  }

  function drawYaml(done) {
    var opened = done >= 1;
    var fixed = done >= 2;
    var v2 = done >= 3;
    var out = frame(20, 15, 370, 220, opened ? 'on' : 'off') + text(36, 40, 'deployment.yaml', 'pp-strong');
    if (opened) {
      out += text(36, 72, 'kind: Deployment', 'pp-code') + text(36, 96, 'metadata:', 'pp-code') + text(36, 120, '  name: proxy', 'pp-code') +
        text(36, 144, 'spec:', 'pp-code') +
        '<rect x="30" y="152" width="350" height="24" rx="4" class="pp-mark is-' + (fixed ? (done === 2 ? 'now' : 'on') : 'bad') + '"/>' +
        text(36, 169, fixed ? '  replicas: 3' : '  replicas:3', 'pp-code') +
        '<rect x="30" y="180" width="350" height="24" rx="4" class="pp-mark is-' + (done === 3 ? 'now' : 'on') + '"/>' +
        text(36, 197, '  image: ghcr.io/kestrel/proxy:' + (v2 ? 'v2' : 'v1'), 'pp-code');
    } else {
      out += text(36, 130, 'Not opened yet', 'pp-small');
    }
    out += arrow(395, 125, 430, 125, fixed ? 'on' : opened ? 'bad' : 'off') +
      text(440, 40, 'The computer reads:', 'pp-strong') +
      box(440, 60, 180, 60, fixed ? '3 copies' : opened ? 'Error' : '?', fixed ? 'replicas = 3' : opened ? 'no space after colon' : 'replicas', fixed ? (done === 2 ? 'now' : 'on') : opened ? 'bad' : 'off') +
      box(440, 135, 180, 60, v2 ? 'version 2' : opened ? 'version 1' : '?', 'image', done === 3 ? 'now' : opened ? 'on' : 'off');
    if (done >= 4) out += text(440, 222, 'Checked: all correct', 'pp-here');
    return out;
  }

  function drawGit(done) {
    var out = box(15, 60, 135, 130, 'Your folder', done >= 1 ? 'watched by Git' : 'kestrel/', done === 1 ? 'now' : 'on') +
      box(175, 60, 135, 130, 'Envelope', 'staged files', since(done, 3)) +
      box(335, 60, 135, 130, 'History', 'your save points', since(done, 4)) +
      box(495, 60, 130, 130, 'origin', 'shared server', since(done, 6)) +
      arrow(152, 125, 172, 125, since(done, 3)) + arrow(312, 125, 332, 125, since(done, 4)) + arrow(472, 125, 492, 125, since(done, 6));
    out += mid(82, 45, done === 2 ? 'Makefile: new' : 'Makefile', 'pp-small');
    if (done === 3) out += mid(242, 45, 'Makefile', 'pp-here');
    if (done >= 4) out += mid(402, 45, 'a1b2c3d', 'pp-here');
    if (done >= 5) out += mid(402, 215, '"first commit", by you', 'pp-small');
    if (done >= 6) out += mid(560, 45, 'a1b2c3d', 'pp-here');
    out += mid(242, 215, 'git add', 'pp-small') + (done >= 5 ? '' : mid(402, 215, 'git commit', 'pp-small')) + mid(560, 215, 'git push', 'pp-small');
    return out;
  }

  function drawContainers(done) {
    return box(15, 30, 150, 70, 'Dockerfile', 'the recipe', since(done, 1)) +
      arrow(170, 65, 235, 65, since(done, 2)) + mid(202, 50, 'build', 'pp-small') +
      box(240, 30, 160, 70, 'Image: proxy', done >= 3 ? 'latest, 180MB' : 'the frozen meal', done === 3 ? 'now' : since(done, 2)) +
      arrow(405, 65, 470, 65, since(done, 4)) + mid(437, 50, 'run', 'pp-small') +
      box(475, 30, 150, 70, 'Container', done >= 4 ? 'running on :8000' : 'not started', since(done, 4)) +
      arrow(320, 105, 320, 155, since(done, 5)) + text(332, 135, 'push', 'pp-small') +
      box(200, 160, 240, 70, 'Registry: ghcr.io', done >= 5 ? 'kestrel/proxy:v1 on the shelf' : 'the shared shelf', since(done, 5));
  }

  function drawPods(done) {
    if (done < 2) return mid(425, 135, done === 1 ? 'no pods yet' : '', 'pp-small');
    if (done === 2) return [1, 2, 3].map(function (n) { return box(150 + n * 115, 80, 100, 46, 'pod ' + n, 'starting', 'now'); }).join('');
    var names = done === 3 ? [1, 2, 3] : done === 4 ? [1, 2, 3, 4] : [2, 3, 4, 5, 6];
    return names.map(function (n, i) {
      var deleted = done === 4 && n === 1;
      var isNew = done === 3 || (done === 4 && n === 4) || (done === 5 && n >= 5);
      return box(265 + (i % 3) * 115, 80 + Math.floor(i / 3) * 62, 100, 46, 'proxy-' + n, deleted ? 'deleted' : 'Running', deleted ? 'bad' : isNew ? 'now' : 'on');
    }).join('');
  }

  function drawKubernetes(done) {
    var wanted = done >= 5 ? 5 : done >= 2 ? 3 : 0;
    return frame(15, 20, 195, 215, done === 1 ? 'now' : since(done, 1)) +
      mid(112, 46, 'control-plane', 'pp-strong') + mid(112, 64, 'the manager', 'pp-small') +
      box(30, 85, 165, 60, wanted ? 'Wanted: ' + wanted : 'Wanted: ?', 'deployment.yaml', done === 2 || done === 5 ? 'now' : wanted ? 'on' : 'off') +
      box(30, 160, 165, 60, done >= 3 ? 'Running: ' + (done >= 5 ? 5 : 3) : 'Running: ' + (done >= 1 ? 0 : '?'), 'it keeps counting', done >= 3 ? 'on' : 'off') +
      arrow(213, 125, 242, 125, since(done, 2)) +
      frame(248, 20, 377, 215, done === 1 ? 'now' : since(done, 1)) +
      mid(436, 46, 'worker-1', 'pp-strong') + mid(436, 64, 'the computer that runs the pods', 'pp-small') +
      drawPods(done);
  }

  function drawGpuServing(done) {
    return box(15, 95, 95, 60, 'You', 'the user', done >= 5 ? 'now' : 'on') +
      arrow(113, 115, 158, 115, since(done, 5)) + arrow(158, 137, 113, 137, since(done, 5)) +
      box(163, 95, 125, 60, 'Gateway', 'the front door', since(done, 4)) +
      arrow(291, 115, 338, 115, since(done, 4)) + arrow(338, 137, 291, 137, since(done, 5)) +
      frame(342, 20, 283, 215, since(done, 1)) +
      mid(483, 46, 'worker-gpu', 'pp-strong') +
      box(358, 95, 115, 60, 'vLLM', done >= 3 ? 'model loaded' : 'not running', since(done, 3)) +
      arrow(476, 125, 496, 125, since(done, 3)) +
      box(500, 95, 112, 60, 'GPU', done >= 2 ? '1 visible' : done >= 1 ? '0 visible' : '?', done >= 2 ? (done === 2 ? 'now' : 'on') : done >= 1 ? 'bad' : 'off') +
      box(385, 175, 200, 46, 'device plugin', 'tells Kubernetes: 1 GPU', since(done, 2)) +
      (done >= 5 ? text(15, 190, '"Kestrel AI is a chat', 'pp-here') + text(15, 210, 'assistant platform."', 'pp-here') : '');
  }

  // captions[n] says in words what the picture shows after n tasks.
  var PICTURES = {
    'p1-terminal': {
      draw: drawTerminal,
      captions: [
        'You are standing in some folder, but you cannot see which one yet.',
        'Now you know: you are in /home/you, your home folder.',
        'Listing the folder shows what it holds: the kestrel folder and the file notes.txt.',
        'You walked into kestrel. It holds one file, README.txt.',
        'Reading README.txt shows the words written inside it.',
        'You are back up in /home/you. The files did not move, only you did.'
      ]
    },
    'p2-yaml': {
      draw: drawYaml,
      captions: [
        'deployment.yaml is a settings file. It is still closed.',
        'The file is open. The marked line has no space after the colon, so the computer cannot read it.',
        'The line is fixed: the computer now reads "3 copies".',
        'The image line now points at version 2 of the app.',
        'You read the file again and both changes are correct.'
      ]
    },
    'p3-git': {
      draw: drawGit,
      captions: [
        'A normal folder with a Makefile in it. Nobody is keeping its history.',
        'Git now watches the folder and is ready to keep its history.',
        'Git sees the Makefile and says it is new: not saved in the history yet.',
        'The Makefile is in the envelope, ready for the next save point.',
        'The envelope is sealed: the history holds its first save point, a1b2c3d.',
        'The history shows who made the save point and the message that explains it.',
        'The same save point is now on origin too, where the whole team can see it.'
      ]
    },
    'p4-containers': {
      draw: drawContainers,
      captions: [
        'The way from recipe to running app: Dockerfile, image, container. Nothing is made yet.',
        'You have read the recipe, the Dockerfile.',
        'Docker followed the recipe and made an image called proxy.',
        'The image is stored on this computer and takes 180MB.',
        'A container is running: the image came alive as a program.',
        'A copy of the image is in the registry, so other computers can download it.'
      ]
    },
    'p5-kubernetes': {
      draw: drawKubernetes,
      captions: [
        'A cluster: one computer manages, another one does the work. You have not looked at it yet.',
        'Both computers (nodes) are ready. No pods are running.',
        'You asked for 3 copies, so Kubernetes is starting 3 pods.',
        'All 3 pods are running: what is wanted and what is running match.',
        'proxy-1 was deleted. Kubernetes noticed and started proxy-4 to get back to 3.',
        'You asked for 5 copies, so Kubernetes added proxy-5 and proxy-6.'
      ]
    },
    'p6-gpu-serving': {
      draw: drawGpuServing,
      captions: [
        'The way a question travels: from you, through the gateway, to the model on a GPU. Nothing is set up yet.',
        'worker-gpu has a GPU inside, but Kubernetes sees 0 of them.',
        'The device plugin told Kubernetes about the GPU: 1 is visible now.',
        'vLLM is running and has loaded the model into the GPU.',
        'The gateway is open and passes requests on to vLLM.',
        'Your question went through the gateway to the model, and the answer streamed back.'
      ]
    }
  };

  // The picture of one Primer after `done` tasks, with its caption. Null for an unknown Primer.
  function picture(primerId, done) {
    if (!Object.prototype.hasOwnProperty.call(PICTURES, primerId)) return null;
    var pic = PICTURES[primerId];
    var stage = Math.max(0, Math.min(pic.captions.length - 1, done));
    var caption = pic.captions[stage];
    return {
      caption: caption,
      svg: '<svg class="primer-picture" viewBox="0 0 ' + WIDTH + ' ' + HEIGHT + '" role="img" aria-label="' + esc(caption) + '">' +
        pic.draw(stage) + '</svg>'
    };
  }

  AIPE.PrimerPictures = { picture: picture };
  if (typeof module !== 'undefined' && module.exports) module.exports = AIPE.PrimerPictures;
})(typeof globalThis !== 'undefined' ? globalThis : window);
