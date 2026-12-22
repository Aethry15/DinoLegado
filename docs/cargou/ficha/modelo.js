'use strict';
// Cargou, anatomía del modelo clásico. Geometría nativa de ficha en un lienzo de 190 × 165.
// Concha y acentos de DinoRPG a la izquierda, tono pastel del cuerpo a la derecha.
// Los índices de las variantes y de los filtros se conservan en ambos canales.
const tones = [
	['Marfil', '#FFF2DF', 'Marfil', '#FFF2DF'],
	['Miel', '#FFCC79', 'Vainilla', '#FFE6AA'],
	['Ámbar', '#FFAA1E', 'Melocotón', '#FFC795'],
	['Menta', '#ECFFD9', 'Té blanco', '#ECFFD9'],
	['Pistacho', '#CBFF97', 'Pastos', '#D7F6AE'],
	['Hielo', '#D5EAFF', 'Hielo', '#D5EAFF'],
	['Celeste', '#97CBFF', 'Cielo', '#B1DAFF'],
	['Acero', '#8BA3D7', 'Bruma', '#B9CAEC'],
	['Arcilla', '#DF7E37', 'Albaricoque', '#F2B495'],
	['Avellana', '#B85F1D', 'Caramelo', '#E7BC98'],
	['Rubí', '#D31818', 'Sandía', '#FAA3A4'],
	['Limón', '#FFF9AE', 'Limón', '#FFF9AE'],
	['Trigo', '#F0DC99', 'Trigo', '#F0DC99'],
	['Brote', '#D1F49B', 'Brote', '#D1F49B'],
	['Oliva', '#BBDB71', 'Pera', '#D9E6A6'],
	['Coral', '#CC5858', 'Pomelo', '#F7B5AE'],
	['Rosa', '#CC7695', 'Magnolia', '#ECB5CE'],
	['Caoba', '#952F04', 'Canela', '#E1ADA0'],
	['Arena', '#A2886F', 'Arena', '#E8D3B2'],
	['Girasol', '#FBCD15', 'Polen', '#FFDF89'],
	['Pizarra', '#4F677D', 'Lluvia', '#ABC4D8'],
	['Plata', '#D2D2D2', 'Perla', '#E1DEE8'],
	['Sol', '#FFEF79', 'Sol', '#FFEF9B'],
	['Grafito', '#939393', 'Lino', '#D3C6C5'],
	['Oro', '#FAD96E', 'Mantequilla', '#FFF0BF'],
	['Jade', '#037259', 'Jade claro', '#A4DFCB'],
	['Laguna', '#329498', 'Laguna', '#A8DCE5'],
	['Turquesa', '#07D0A9', 'Menta', '#ABF1DC'],
	['Aguamarina', '#71ECDF', 'Agua', '#C6F8F2'],
	['Esmeralda', '#55B440', 'Manzana', '#B3E7AC'],
	['Helecho', '#6D8929', 'Helecho', '#C2DAA3'],
	['Lima', '#C9DB24', 'Lima suave', '#E6F6A8'],
	['Salvia', '#95B895', 'Eucalipto', '#BFDCC7'],
	['Cobalto', '#5176E2', 'Aciano', '#A9C4FC'],
	['Índigo', '#6063B8', 'Bígaro', '#B9BCF5'],
	['Lavanda', '#9993FF', 'Lavanda', '#D6D1FF'],
	['Ciruela', '#603F83', 'Lila', '#D2B7E7'],
	['Amatista', '#9273DB', 'Glicina', '#C5ADF1'],
	['Orquídea', '#CC8AE5', 'Orquídea', '#EDC3F4'],
	['Malva', '#8E448D', 'Malva', '#E0B3D8'],
	['Frambuesa', '#992245', 'Rosa té', '#F6AEC1'],
	['Fresa', '#F589AC', 'Fresa', '#FFC3D9'],
	['Pétalo', '#FEDEEC', 'Pétalo', '#FEDEEC'],
	['Salmón', '#FF9F85', 'Salmón', '#FACBC0'],
	['Fuego', '#E74308', 'Papaya', '#FFB79C'],
	['Granate', '#832E2E', 'Cerezo', '#E9A7B0'],
	['Carbón', '#64616B', 'Niebla', '#BEBCCF'],
	['Nieve', '#FFFFF7', 'Nata', '#FFFBDF']
];
const order = [
	47, 0, 42, 43, 1, 12, 18, 21, 11, 22, 24, 19, 2, 8, 9, 17, 41, 16, 15, 44, 10, 40, 45, 46, 3, 13, 4, 14, 31, 29, 30,
	32, 5, 28, 27, 26, 25, 6, 7, 33, 20, 23, 34, 35, 37, 38, 39, 36
];
const standard = Array.from({ length: 13 }, (_, i) => i);
const choices = [
	[standard, standard],
	[
		[12, 1, 2, 8, 13, 14, 6, 7, 9, 15, 11, 16],
		[0, 11, 2, 17, 18, 19, 20, 8, 9]
	],
	[
		[21, 22],
		[23, 24]
	],
	[order, order]
];
const allMode = choices.length - 1;
function readColors() {
	const query = new URLSearchParams(location.search);
	const pair = ['concha', 'cuerpo'].map(key => query.get(key));
	if (!pair.every(value => value !== null && /^\d+$/.test(value) && order.includes(Number(value)))) return null;
	return { shell: Number(pair[0]), body: Number(pair[1]) };
}
const presets = [
	['Clásico', 0, 7, 2],
	['Celeste', 0, 6, 2],
	['Bruma', 0, 7, 0],
	['Musgo', 0, 4, 6],
	['Ámbar', 0, 2, 8],
	['Magma', 0, 11, 10],
	['Coral', 1, 16, 0],
	['Bosque', 1, 14, 20],
	['Plata', 2, 21, 23],
	['Oro', 2, 22, 24],
	['Eclipse', allMode, 36, 24],
	['Atolón', allMode, 27, 36],
	['Sakura', allMode, 41, 42],
	['Ascuas', allMode, 46, 44],
	['Marea', allMode, 33, 28],
	['Bambú', allMode, 25, 31],
	['Nebulosa', allMode, 35, 40],
	['Mariposa', allMode, 43, 26],
	['Cereza', allMode, 40, 1],
	['Aurora', allMode, 37, 27],
	['Loto', allMode, 28, 39],
	['Ocaso', allMode, 2, 34]
];
// Como en ColorOffsetShader: textura original + color del canal – blanco, recortado a RGB.
function tone(color, mask) {
	const rgb = color.slice(1).match(/../g);
	return (
		'#' +
		rgb
			.map((c, k) =>
				Math.max(0, parseInt(c, 16) + parseInt(mask.slice(k * 2, k * 2 + 2), 16) - 255)
					.toString(16)
					.padStart(2, '0')
			)
			.join('')
			.toUpperCase()
	);
}
function ramp(color, small = false) {
	const [ink, deep, shade, mid, light] = (
		small ? ['a36a6a', 'd6baba', 'd6baba', 'faf8f8', 'faf8f8'] : ['a36a6a', 'cca9a9', 'e0cbcb', 'f2eaea', 'ffffff']
	).map(t => tone(color, t));
	return { ink, deep, shade, mid, light };
}
function channel(name, color) {
	const { mid, shade, ink } = ramp(color, true);
	return { name, color, ...ramp(color), combat: { mid, shadow: shade, line: ink } };
}
const palette = {
	shell: tones.map(([name, color]) => channel(name, color)),
	body: tones.map(([, , name, color]) => channel(name, color))
};
function cargou({ shell, body }, small = false, stage = 0) {
	const s = ramp(palette.shell[shell].color, small),
		b = ramp(palette.body[body].color, small);
	const w = small ? 15 : 5,
		outer = small ? 17 : 10;
	const grad = (id, r, x, y, radius) =>
		'<radialGradient id="' +
		id +
		'" gradientUnits="userSpaceOnUse" cx="' +
		x +
		'" cy="' +
		y +
		'" r="' +
		radius +
		'"><stop offset="47.843137%" stop-color="' +
		r.light +
		'"/><stop offset="88.235294%" stop-color="' +
		r.mid +
		'"/></radialGradient>';
	const group = (name, content) => '<g id="' + name + '">' + content + '</g>';
	const p = (d, fill = 'none', edge = 'none', weight = w) =>
		'<path d="' + d + '" fill="' + fill + '" stroke="' + edge + '" stroke-width="' + weight + '"/>';
	const el = (cx, cy, rx, ry, c, stroke = 'none', weight = w) =>
		'<ellipse cx="' +
		cx +
		'" cy="' +
		cy +
		'" rx="' +
		rx +
		'" ry="' +
		ry +
		'" fill="' +
		c +
		'" stroke="' +
		stroke +
		'" stroke-width="' +
		weight +
		'"/>';
	const under = [],
		over = [];
	function part(id, d, paint, content) {
		under.push(p(d, '#660000', '#660000', outer));
		over.push(
			group(
				id,
				p(d, paint.light === paint.mid ? paint.light : 'url(#' + (paint === s ? 'concha' : 'pie') + ')') +
					content +
					p(d, 'none', paint.ink)
			)
		);
	}
	const detail = x => (small ? '' : x);
	const bodyPath =
		'M370 688 Q431 616 557 570 Q656 567 718 613 C764 625 787 663 776 706 C766 746 719 761 665 760 Q622 760 592 755 Q558 750 505 754 C432 754 388 731 370 688 Z';
	part(
		'cuerpo',
		bodyPath,
		b,
		p(
			'M370 688 Q431 616 557 570 Q636 566 678 610 C598 615 573 661 530 711 Q555 711 578 715 L588 710 L584 716 C654 739 730 764 776 686 C775 748 723 761 665 760 Q622 760 592 755 Q558 750 505 754 C432 754 388 731 370 688',
			b.shade
		) +
			p('M392 690 L496 605 Q589 581 658 603 C570 624 561 658 507 710 Q488 737 432 741Z', b.deep) +
			detail(p('M568 750 L584 729 L580 741 Z M590 726 L598 711 L596 722 Z M525 702 Q537 682 550 677 L530 700Z', b.deep))
	);
	const shellPath =
		'M295 542 C297 487 321 431 348 408 Q355 397 367 389 C400 335 464 248 500 246 C538 240 609 323 640 408 Q655 444 659 508 Q661 548 682 575 Q705 583 716 609 C642 581 575 618 522 681 C486 725 453 745 398 726 Q321 701 304 587 Q293 566 295 542 Z';
	const swirl = 'M300 568 C321 648 458 612 489 524 C516 448 454 416 391 488 C337 549 422 576 439 519';
	part(
		'caparazon',
		shellPath,
		s,
		p(
			'M295 542 C297 487 321 431 348 408 Q355 397 367 389 C397 338 451 269 484 251 Q450 284 410 394 L432 380 L405 410 Q394 463 380 497 Q365 557 430 524 L414 548 L390 553 Q362 566 368 585 Q405 620 487 527 L463 576 L472 569 Q442 615 397 646 Q385 668 441 675 L429 678 Q473 682 510 644 C559 589 655 528 716 609 C642 581 575 618 522 681 C486 725 453 745 398 726 Q321 701 304 587 Q293 566 295 542Z',
			s.shade
		) +
			p(
				'M303 583 C340 654 456 597 485 538 C474 584 398 623 344 625 Q331 670 383 717 Q315 682 303 583Z M369 531 Q389 557 432 531 Q383 582 369 531Z M439 733 Q479 713 524 659 Q596 573 704 599 C612 587 569 630 522 681 Q480 733 439 733Z',
				s.deep
			) +
			p(
				'M425 697 Q454 691 479 664 Q575 547 675 575 Q700 580 711 603 C627 571 549 635 514 679 Q491 707 457 718 L483 693 Q454 700 425 697Z',
				s.mid
			) +
			p('M429 698 C495 693 530 555 675 575 Q573 556 492 669 Q462 696 429 698Z', s.ink) +
			p(swirl, 'none', s.ink, small ? 16 : 5) +
			p(
				'M435 505 Q449 516 426 539 Q444 518 435 505Z M321 444 L352 406 L386 397 L364 407Z M389 412 L431 381 L403 408 L415 396Z',
				s.ink
			) +
			detail(
				p(
					'M312 550 L331 525 L316 549Z M316 564 L338 536 L320 563Z M326 576 L344 550 L329 577Z M359 655 L365 634 L362 660Z M365 679 L371 647 L368 654Z M511 638 L533 610 L521 633 L541 620 L517 639 L526 623 Z M446 719 L453 707 L450 718Z M312 501 L334 479 L318 501Z',
					s.ink
				)
			) +
			detail(
				'<g transform="rotate(-35 537 316)">' + el(537, 316, 12, 40, '#fff') + el(538, 385, 5.5, 9, '#fff') + '</g>'
			)
	);
	const far = 'M721 615 Q738 554 798 495 L825 516 Q768 563 751 630Z';
	part('tallo-lejano', far, b, p('M721 615 Q745 545 798 495 L825 516 L805 534 L781 523 Q756 551 734 620Z', b.shade));
	const near = 'M647 506 L684 513 Q651 570 688 637 Q675 666 650 640 Q622 584 647 506Z';
	part(
		'tallo-cercano',
		near,
		b,
		p('M647 506 L684 513 L671 546 L650 540 Q634 601 680 647 Q661 654 650 640 Q622 584 647 506Z', b.shade) +
			p('M650 510 L684 513 L679 526 L639 535Z', b.deep)
	);
	over.push(p('M647 636 Q664 663 688 637 Q686 660 646 650Z', b.shade));
	function eye(name, transform) {
		const border = 'M-74 13 C-76 -36 -37 -78 11 -77 C53 -77 86 -47 82 -3 C79 47 34 80 -16 70 Q-73 65 -74 13Z';
		const white = 'M-42 15 C-43 -20 -12 -60 27 -59 C57 -58 81 -37 80 -5 C79 33 48 61 6 56 Q-40 51 -42 15Z';
		const wrap = content => '<g transform="' + transform + '">' + content + '</g>';
		under.push(wrap(p(border, '#660000', '#660000', outer)));
		over.push(
			group(
				name,
				wrap(
					p(border, b.light) +
						p('M-74 0 Q-59 68 26 60 L30 65 Q-33 90 -67 44Z', b.shade) +
						p(border, 'none', b.ink) +
						p(white, '#fff9e4') +
						p('M-41 12 Q-32 34 -8 28 L-13 34 Q16 20 59 24 L35 56 C-15 65 -41 48 -41 12Z', '#d9bea1') +
						p(white, 'none', b.ink, small ? 7 : 3.8) +
						el(35, 13, 34, 35, '#281b22') +
						detail(p('M4 25 Q36 51 66 25 Q61 47 35 48 Q12 48 4 25Z', '#4c2720')) +
						el(43, -4, small ? 12 : 8, small ? 12 : 8, '#fff') +
						detail(p('M-63 17 L-55 5 L-59 17 Z M-59 29 L-47 13 L-56 30 Z M-51 34 L-43 27 L-47 34Z', b.ink))
				)
			)
		);
	}
	eye('ojo-lejano', 'translate(833 473) scale(.81 .79)');
	eye('ojo-cercano', 'translate(687 460) rotate(-8)');
	over.push(
		group(
			'boca',
			p(
				'M710 680 Q722 685 729 693 L739 682 L730 696 L737 709 L726 700 L711 713 L723 695Z',
				'#660000',
				'#660000',
				small ? 7 : 2
			)
		)
	);
	const wounds =
		stage > 0 && !small
			? group(
					'marcas',
					(stage === 2
						? el(618, 679, 42, 24, '#58305288') +
							p(
								'M534 415 L565 375 L544 416 L549 411 L548 440 Q537 453 540 420Z M587 672 L648 656 L603 679 L599 702 Q590 715 593 685Z',
								'#98212a'
							)
						: '') +
						p(
							'M515 476 L573 422 M514 494 L559 456 M556 453 L569 477 M610 691 L633 674 M622 673 L630 687',
							'none',
							'#fff2cf',
							6
						) +
						p(
							'M515 470 L573 416 L547 449 L568 472 L543 453 L514 488 L534 453Z M607 687 L634 669 L624 678 L630 690 L619 680Z',
							'#733445',
							'#733445',
							3
						)
				)
			: '';
	return (
		'<svg xmlns="http://www.w3.org/2000/svg" viewBox="210 170 760 660" width="190" height="165" stroke-linejoin="round" stroke-linecap="round"><defs>' +
		grad('concha', s, 527, 338, 302) +
		grad('pie', b, 727, 620, 246) +
		'</defs>' +
		group('borde', under.join('')) +
		over.join('') +
		wounds +
		'</svg>'
	);
}
