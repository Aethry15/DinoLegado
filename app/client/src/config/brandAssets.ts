import type { PublicBrandVariant } from '@dinorpg/core/models/game/publicGameConfig.js';

import anniversaryLogo from '../assets/brand/logo-anniversary.webp';
import christmasLogo from '../assets/brand/logo-christmas-r2.webp';
import classicLogo from '../assets/brand/logo-classic.webp';
import classicLogoLarge from '../assets/brand/logo-classic-large.webp';
import halloweenLogo from '../assets/brand/logo-halloween.webp';
import warLogo from '../assets/brand/logo-war.webp';

/** Se ven a 287 px de ancho como mucho: miden 868, el triple, para las pantallas más finas. */
export const brandLogos: Record<PublicBrandVariant, string> = {
	classic: classicLogo,
	christmas: christmasLogo,
	halloween: halloweenLogo,
	war: warLogo,
	anniversary: anniversaryLogo
};

/** Solo para la portada, que lo pinta hasta a 1287 px de ancho. */
export const homeLogo = classicLogoLarge;
