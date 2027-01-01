'use strict';
// Cargou, anatomía de las variantes. Geometría nativa de ficha en un lienzo de 190 × 165.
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
function readVariant() {
	const index = Number(new URLSearchParams(location.search).get('variante'));
	return Number.isInteger(index) && Cargou.variants[index] ? index : 0;
}
function cargou({ shell, body, variant = 0 }, small = false, stage = 0) {
	const { form, trim, eye: iris, mouth } = Cargou.variants[variant];
	const tall = form === 'alta',
		spiked = form === 'pinchos';
	const low = ['lisa', 'placas', 'mosaico'].includes(form);
	const s = ramp(palette.shell[shell].color, small),
		b = ramp(palette.body[body].color, small);
	const a = trim === undefined ? b : ramp(palette.shell[trim].color, small);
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
	const clips = [],
		under = [],
		over = [];
	function part(id, d, paint, content) {
		// El SVG descargable de combate conserva los planos grandes del sprite.
		if (small) {
			if (id === 'espina-lateral') return;
			if (id === 'cuerpo') content = p('M235 545H668Q589 628 598 725Q769 762 828 671V830H228Z', b.shade);
			else if (id !== 'caparazon') content = '';
			else if (low) {
				content = p('M290 451Q411 603 695 513V702H287Z', s.shade);
				if (form !== 'lisa') content += p('M365 494L460 533L500 395M460 533L519 619', 'none', s.ink, 12);
			} else {
				content =
					p('M271 381Q328 718 537 585Q620 540 735 571V770H275Z', s.shade) +
					p('M301 555C342 624 501 524 461 471Q432 426 376 492', 'none', s.ink, 14);
			}
		}
		under.push(p(d, '#660000', '#660000', outer));
		clips.push('<clipPath id="recorte-' + id + '"><path d="' + d + '"/></clipPath>');
		over.push(
			group(
				id,
				p(
					d,
					paint.light === paint.mid
						? paint.light
						: 'url(#' + (paint === s ? 'concha' : paint === b ? 'pie' : 'acento') + ')'
				) +
					'<g clip-path="url(#recorte-' +
					id +
					')">' +
					content +
					'</g>' +
					p(d, 'none', paint.ink)
			)
		);
	}
	const detail = x => (small ? '' : x);
	// Luces de borde y planos de sombra de la ficha. El boceto pequeño conserva dos tonos.
	const glint = (d, alpha = '70') => detail(p(d, '#ffffff' + alpha));
	const tint = (d, c, alpha) => detail(p(d, c + alpha));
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
			detail(
				p('M568 750 L584 729 L580 741 Z M590 726 L598 711 L596 722 Z M525 702 Q537 682 550 677 L530 700Z', b.deep)
			) +
			detail(
				p(
					'M446 737 Q479 732 506 724 L495 732 Q547 728 598 745 L591 739 Q697 772 765 720 Q750 756 668 758 Q618 758 580 752 Q551 749 501 752 Q473 751 446 737Z',
					b.deep
				)
			) +
			tint('M519 718 Q563 717 586 729 L575 725 Q554 719 519 718Z', b.ink, '87') +
			glint('M697 622 Q734 627 744 647 Q738 653 730 645 Q721 635 697 622Z M748 652L753 660Q744 659 748 652Z', '9c') +
			glint('M547 698Q579 650 623 640 Q577 659 547 698Z M604 737Q686 758 733 740 Q694 758 604 737Z', '52') +
			tint('M515 741L522 731L519 740Z M525 745L534 733L530 744Z M735 733L742 724L740 730Z', b.ink, 'b0')
	);
	// La espiral de las conchas altas y redondas tiene el mismo centro.
	if (!low) {
		if (spiked) {
			part(
				'espina-trasera',
				'M377 453 Q346 419 345 358 Q354 351 421 403Z',
				a,
				p('M347 362Q357 384 400 414L377 450Z', a.shade) + glint('M360 367L402 397L380 388Z')
			);
			part('espina-lateral', 'M319 567L264 490 Q262 478 346 488Z', a, p('M271 494L338 516L318 564Z', a.deep));
		}
		const shellPath = !tall
			? 'M295 542 C302 427 386 356 487 355 C598 353 652 424 659 508 Q661 548 682 575 Q705 583 716 609 C642 581 575 618 522 681 C486 725 453 745 398 726 Q321 701 304 587 Q293 566 295 542 Z'
			: 'M295 542 C297 487 321 431 348 408 Q355 397 367 389 C400 335 464 248 500 246 C538 240 609 323 640 408 Q655 444 659 508 Q661 548 682 575 Q705 583 716 609 C642 581 575 618 522 681 C486 725 453 745 398 726 Q321 701 304 587 Q293 566 295 542 Z';
		const swirl = 'M300 568 C321 648 458 612 489 524 C516 448 454 416 391 488 C337 549 422 576 439 519';
		part(
			'caparazon',
			shellPath,
			s,
			p(
				(tall
					? 'M295 542 C297 487 321 431 348 408 Q355 397 367 389 C397 338 451 269 484 251 Q450 284 410 394 L432 380 L405 410'
					: 'M295 542 C302 427 386 356 487 355 Q425 374 406 424') +
					' Q394 463 380 497 Q365 557 430 524 L414 548 L390 553 Q362 566 368 585 Q405 620 487 527 L463 576 L472 569 Q442 615 397 646 Q385 668 441 675 L429 678 Q473 682 510 644 C559 589 655 528 716 609 C642 581 575 618 522 681 C486 725 453 745 398 726 Q321 701 304 587 Q293 566 295 542Z',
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
				tint(
					'M379 498 C438 424 489 438 493 485 Q463 422 379 498Z M301 568 C332 644 474 586 494 506 Q480 579 391 609 Q319 635 301 568Z',
					s.deep,
					'cd'
				) +
				glint(
					'M382 502 Q427 432 472 456 Q440 448 403 486 L410 476Z M477 460 Q496 473 482 510 Q486 479 477 460Z M382 517Q382 540 412 534Q379 547 382 517Z',
					'87'
				) +
				glint(
					'M464 677 Q528 609 598 597 Q535 618 486 668 L493 655Z M602 592 Q659 577 695 596 Q647 587 602 592Z',
					'78'
				) +
				tint(
					'M318 609Q337 623 377 617L352 622Q345 663 379 703Q338 675 331 640Z M462 721 Q510 685 538 648Q505 694 462 721Z',
					s.ink,
					'65'
				) +
				p(swirl, 'none', s.ink, small ? 16 : 6.5) +
				p('M435 505 Q449 516 426 539 Q444 518 435 505Z', s.ink) +
				(tall ? detail(p('M321 444 L352 406 L386 397 L364 407Z M389 412 L431 381 L403 408 L415 396Z', s.ink)) : '') +
				detail(
					p(
						'M312 550 L331 525 L316 549Z M316 564 L338 536 L320 563Z M326 576 L344 550 L329 577Z M359 655 L365 634 L362 660Z M365 679 L371 647 L368 654Z M511 638 L533 610 L521 633 L541 620 L517 639 L526 623 Z M446 719 L453 707 L450 718Z M312 501 L334 479 L318 501Z',
						s.ink
					)
				) +
				detail(
					tall
						? group(
								'luz-alta',
								glint('M457 292Q498 229 556 302Q510 267 497 273L504 267Q485 266 457 292Z', '64') +
									tint('M570 318 Q636 381 641 468Q605 392 578 396 L598 396 Q594 371 570 318Z', s.mid, 'c8') +
									glint('M605 447Q589 357 552 315Q590 339 611 424L604 411Z', '47') +
									'<g transform="rotate(-35 537 316)">' +
									el(537, 316, 11, 35, '#fff') +
									el(538, 376, 5, 8, '#fff') +
									'</g>' +
									p(
										'M466 313L451 337L461 328Z M453 325L439 339L450 333Z M578 532L568 544L578 538Z M585 533L578 542L584 537Z',
										s.deep
									)
							)
						: group(
								'luz-redonda',
								glint('M455 367Q553 349 605 418Q534 365 455 367Z') +
									'<g transform="rotate(31 554 403)">' +
									el(554, 403, 29, 10, '#fff') +
									el(600, 402, 7, 5, '#fff') +
									'</g>'
							)
				)
		);
		if (spiked) {
			over.push(
				group(
					'espinas',
					tint('M454 361 Q480 380 533 365 Q493 397 454 361Z M417 496 Q457 533 404 555 L359 531Z', s.deep, 'cd') +
						p('M455 364Q462 308 492 273 Q505 269 531 363 Q508 378 455 364Z', a.light, a.ink, 7) +
						p('M457 360 Q466 313 492 276 L484 350 Q496 360 524 361 Q499 372 457 360Z', a.shade) +
						glint('M495 292Q514 323 513 342Q497 322 495 292Z', 'c2') +
						p('M414 476 Q444 494 408 537 Q383 536 316 464 Q315 454 414 476Z', a.light, a.ink, 7) +
						p('M326 468L402 508L419 492Q418 518 404 533 Q359 506 326 468Z', a.shade) +
						glint('M338 466 Q395 474 404 482 Q388 491 338 466Z', 'ae')
				)
			);
		}
	} else {
		// Caparazón bajo y borde carnoso continuo.
		const plates = form === 'placas';
		const dome = plates
			? 'M316 614L328 552L358 535L367 492L414 479L425 440L478 431L491 403L556 392L610 412L625 453L652 467L683 580 Q574 582 499 660 L380 665Z'
			: 'M311 604 C326 366 618 366 674 550 L686 582 Q569 582 480 667 L367 669Z';
		part(
			'caparazon',
			dome,
			s,
			p('M317 605Q351 515 408 492Q356 599 499 569L672 546L683 580Q581 578 483 656L380 664Z', s.shade) +
				p('M321 596Q400 643 474 587 Q578 511 656 550 L675 570L466 658L365 651Z', s.deep) +
				(form === 'lisa'
					? glint('M453 454 Q520 410 589 467 Q507 433 453 454Z', '65') +
						tint('M347 575L362 549L352 574Z M361 581L374 555L368 575Z M567 509L580 493L572 508Z', s.ink, 'b2')
					: p(
							'M328 554L393 561L426 612L466 546L424 490L478 477L515 496L584 467L618 497L651 473 M424 490L372 497 M393 561L424 490 M466 546L528 540L515 496 M528 540L567 582 M584 467L577 433L522 422L478 435L478 477 M522 422L536 403 M618 497L607 550',
							'none',
							s.ink,
							small ? 12 : 6
						) +
						p(
							'M393 562L425 492L464 548L426 611Z M522 497L583 469L611 497L563 532L532 540Z M479 473L480 439L522 424L520 467Z',
							s.deep
						) +
						glint(
							'M431 497L472 483L506 499L473 495L480 491Z M382 503L412 499L383 516Z M533 501L581 476L564 491Z M341 559L384 570L350 569Z',
							'a2'
						)) +
				'<g transform="rotate(16 555 450)">' +
				el(555, 450, 27, 9, '#ffffffd4') +
				el(596, 450, 6, 4, '#ffffffcb') +
				'</g>'
		);
		part(
			'ribete',
			'M299 568 Q325 559 355 593 Q402 639 470 590 C548 527 648 509 711 607 Q601 589 515 691 C404 803 275 679 299 568Z',
			a,
			p(
				'M299 577 Q343 665 426 641 L402 654 Q459 650 527 600 L517 614 Q630 548 704 604 Q595 593 514 690 C400 795 280 683 299 577Z',
				a.shade
			) +
				p('M320 663 Q416 759 512 660 Q602 578 681 600 Q591 598 514 689 Q405 785 320 663Z', a.deep) +
				glint('M332 586Q383 645 458 609 Q394 659 332 586Z M485 592Q562 527 624 556 Q577 550 551 567 L558 560Z', '9b') +
				tint('M360 689L369 669L365 688Z M374 696L382 672L378 696Z M473 693L484 673L478 694Z', a.ink, 'a7')
		);
	}
	if (iris === 'cuerno') {
		const horn = (name, d, shade, light) => part(name, d, a, p(shade, a.shade) + glint(light, 'b6'));
		horn(
			'cuerno-lejano',
			'M725 626Q737 495 891 393 Q793 505 768 633Q752 646 725 626Z',
			'M728 624Q748 495 883 400 Q756 518 749 635Z',
			'M778 539Q805 481 839 451 Q798 514 778 539Z'
		);
		horn(
			'cuerno-cercano',
			'M648 638Q590 481 730 339Q642 495 695 639Q676 662 648 638Z',
			'M651 638Q594 481 727 345 Q619 496 673 647Z',
			'M665 480Q642 526 671 603 Q656 522 665 480Z'
		);
	} else {
		const far = 'M721 615 Q738 554 798 495 L825 516 Q768 563 751 630Z';
		part(
			'tallo-lejano',
			far,
			b,
			p('M721 615 Q745 545 798 495 L825 516 L805 534 L781 523 Q756 551 734 620Z', b.shade) +
				glint('M799 528Q765 558 749 600Q779 552 799 528Z', '80')
		);
		const near = 'M647 506 L684 513 Q651 570 688 637 Q675 666 650 640 Q622 584 647 506Z';
		part(
			'tallo-cercano',
			near,
			b,
			p('M647 506 L684 513 L671 546 L650 540 Q634 601 680 647 Q661 654 650 640 Q622 584 647 506Z', b.shade) +
				p('M650 510 L684 513 L679 526 L639 535Z', b.deep) +
				glint('M662 551Q649 595 672 629 Q658 590 662 551Z', 'a6') +
				tint('M637 580L648 575L639 582Z M641 592L650 584L642 594Z', b.ink, '8e')
		);
		over.push(p('M647 636 Q664 662 688 637 Q680 663 650 651Z', b.shade));
		function eye(name, transform) {
			const border = 'M-74 13 C-76 -36 -37 -78 11 -77 C53 -77 86 -47 82 -3 C79 47 34 80 -16 70 Q-73 65 -74 13Z';
			const white = 'M-42 15 C-43 -20 -12 -60 27 -59 C57 -58 81 -37 80 -5 C79 33 48 61 6 56 Q-40 51 -42 15Z';
			const wrap = content => '<g transform="' + transform + '">' + content + '</g>';
			under.push(wrap(p(border, '#660000', '#660000', outer)));
			if (small) {
				const slit = iris === 'felino',
					ruby = iris === 'rubí';
				const lid = iris === 'sueño' ? p('M-74 13C-76 -36 -37 -78 11 -77C53 -77 86 -47 82 -3Z', b.light, b.ink, 9) : '';
				over.push(
					group(
						name,
						wrap(
							p(border, '#fff3d8', b.ink) +
								el(
									slit ? 21 : 31,
									slit ? -4 : 10,
									slit ? 11 : ruby ? 25 : 36,
									slit ? 57 : ruby ? 27 : 37,
									ruby ? '#bd1526' : '#49262a'
								) +
								lid
						)
					)
				);
				return;
			}
			function pupil() {
				if (iris === 'felino')
					return p('M26 -52Q51 3 24 54Q0 4 26 -52Z', '#241521') + detail(p('M23 -35L19 -1L27 -18Z', '#5d3534'));
				if (iris === 'rubí')
					return (
						el(34, 14, 24, 25, '#cb182d', '#6c1420', 3) +
						el(39, 15, 11, 14, '#380f1e') +
						el(40, 0, 7, 7, '#fff') +
						glint('M19 20Q26 35 39 34Q27 42 19 20Z', '99')
					);
				if (iris === 'sueño')
					return (
						el(24, 11, 32, 31, '#281b22') +
						el(38, 21, 5, 4, '#fff') +
						p('M-41 16C-41 -27 -8 -63 29 -58Q82 -53 79 -4 Q19 -10 -41 16Z', b.light, b.ink, 5) +
						p('M-35 9 Q16 -22 77 -8 L78 -5 Q24 -10 -35 11Z', b.shade) +
						glint('M2 -42Q36 -64 56 -38Q39 -46 2 -42Z')
					);
				return (
					el(35, 13, 34, 35, '#281b22') +
					detail(
						p('M4 25 Q36 51 66 25 Q61 47 35 48 Q12 48 4 25Z', '#593126') +
							p('M12 32Q36 49 59 33Q42 52 12 32Z', '#976042') +
							el(31, 8, 23, 24, '#180f19') +
							el(55, 7, 3, 3, '#fff5ea')
					) +
					el(43, -4, 8, 8, '#fff')
				);
			}
			over.push(
				group(
					name,
					wrap(
						p(border, b.light) +
							p('M-74 0 Q-59 68 26 60 L30 65 Q-33 90 -67 44Z', b.shade) +
							tint('M-65 33 Q-31 83 37 59 Q-24 89 -65 33Z', b.deep, 'd4') +
							glint('M-50 -37 Q-22 -77 23 -70 Q-18 -66 -50 -37Z', 'b8') +
							p(border, 'none', b.ink) +
							p(white, '#fff9e4') +
							p('M-41 12 Q-32 34 -8 28 L-13 34 Q16 20 59 24 L35 56 C-15 65 -41 48 -41 12Z', '#d9bea1') +
							p(white, 'none', b.ink, 3.8) +
							pupil() +
							detail(p('M-63 17 L-55 5 L-59 17 Z M-59 29 L-47 13 L-56 30 Z M-51 34 L-43 27 L-47 34Z', b.ink))
					)
				)
			);
		}
		eye('ojo-lejano', 'translate(833 473) scale(.81 .79)');
		eye('ojo-cercano', 'translate(687 460) rotate(-8)');
	}
	function drawMouth() {
		if (small && mouth === 'dientes')
			return (
				p('M612 666Q668 698 753 666C754 748 631 759 612 666Z', '#fff7de', '#671c13', 9) +
				p('M656 681L688 714L711 681', 'none', '#79291d', 7)
			);
		if (small && mouth === 'rueda')
			return (
				el(702, 695, 48, 42, '#a12225', '#671c13', 9) +
				p('M684 663L702 684L719 663Z M684 727L702 706L719 727Z', '#fff2cd')
			);
		if (mouth === 'raya') return p('M668 698 Q698 693 736 697', 'none', '#4f1916', 8);
		if (mouth === 'dientes')
			return (
				p('M612 666 Q668 698 753 666 C754 748 631 759 612 666Z', '#fff7de', '#671c13', 6) +
				p('M616 669Q684 697 750 669L746 684Q676 701 619 678Z', '#dec3a2') +
				p('M618 672L647 716L658 683L682 729L700 683L719 718L731 675L745 698', 'none', '#79291d', 4)
			);
		if (mouth === 'rueda') {
			const teeth = Array.from(
				{ length: 8 },
				(_, i) =>
					'<g transform="rotate(' + i * 45 + ')">' + p('M-11 -36 L0 -16 L10 -36Z', '#fff5d7', '#8c2a27', 2) + '</g>'
			).join('');
			return (
				'<g transform="translate(702 695) scale(1.16 .96)">' +
				el(0, 0, 43, 42, '#b72e36', '#53121c', 5) +
				el(0, 0, 35, 35, '#661520') +
				teeth +
				glint('M-26 -31 Q-5 -44 12 -38 Q-11 -38 -26 -31Z') +
				'</g>'
			);
		}
		if (mouth === 'labios')
			return (
				p(
					'M658 696Q682 692 687 680 Q697 668 713 681 Q731 663 744 683L762 693Q750 695 737 710Q716 731 690 711Z',
					'#db2830',
					'#780d19',
					5
				) +
				p('M664 695Q689 690 711 696 Q727 686 753 693 Q720 694 714 703Q690 695 664 695Z', '#760f19') +
				glint('M690 685Q694 674 708 683Q697 681 690 685Z M697 707Q711 715 725 709Q714 719 697 707Z', 'cf')
			);
		return p(
			'M710 680 Q722 685 729 693 L739 682 L730 696 L737 709 L726 700 L711 713 L723 695Z',
			'#660000',
			'#660000',
			small ? 7 : 2
		);
	}
	over.push(group('boca', drawMouth()));
	const wounds =
		stage > 0 && !small
			? group(
					'marcas',
					'<g transform="translate(' +
						(low ? '-83 93' : tall ? '0 0' : '-12 42') +
						')">' +
						(stage === 2 ? p('M534 415 L565 375 L544 416 L549 411 L548 440 Q537 453 540 420Z', '#98212a') : '') +
						p('M515 476 L573 422 M514 494 L559 456 M556 453 L569 477', 'none', '#fff2cf', 6) +
						p('M515 470 L573 416 L547 449 L568 472 L543 453 L514 488 L534 453Z', '#733445', '#733445', 3) +
						'</g>' +
						'<g transform="translate(' +
						(mouth === 'dientes' ? '-32 22' : '0 0') +
						')">' +
						(stage === 2
							? el(618, 679, 42, 24, '#58305288') +
								p('M587 672 L648 656 L603 679 L599 702 Q590 715 593 685Z', '#98212a')
							: '') +
						p('M610 691 L633 674 M622 673 L630 687', 'none', '#fff2cf', 6) +
						p('M607 687 L634 669 L624 678 L630 690 L619 680Z', '#733445', '#733445', 3) +
						'</g>'
				)
			: '';
	return (
		'<svg xmlns="http://www.w3.org/2000/svg" viewBox="210 170 760 660" width="190" height="165" stroke-linejoin="round" stroke-linecap="round"><defs>' +
		grad('concha', s, 527, tall ? 338 : 440, tall ? 302 : 229) +
		(a !== b ? grad('acento', a, 560, 440, 313) : '') +
		grad('pie', b, 727, 620, 246) +
		clips.join('') +
		'</defs>' +
		group('borde', under.join('')) +
		over.join('') +
		wounds +
		'</svg>'
	);
}
