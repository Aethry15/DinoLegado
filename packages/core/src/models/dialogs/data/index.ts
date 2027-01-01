import { alzaimDialogs, alzaimMissionDialogs } from './alzaim.dialog.js';
import { archisageDialog } from './archisage.dialog.js';
import { atlanteGuardDialog } from './atlanteGuard.dialog.js';
import { baoBobDialog } from './baoBob.dialog.js';
import { baoFanDialog } from './baoFan.dialog.js';
import { brocDialog } from './broc.dialog.js';
import { caushDialogs } from './caush.dialog.js';
import {
	clinicAnnaFinishedDialog,
	clinicAnnaIntroDialog,
	clinicAnnaNewClanDialog,
	clinicAnnaOpeningDialog,
	clinicAnnaReturnDialog,
	clinicAnnaSiteDialog,
	clinicEugeneInjectionDialog,
	clinicMichelInjectionDialog,
	clinicWineSellerDialog
} from './clinic.dialog.js';
import { clinicAnnaServicesDialog } from './clinicServices.dialog.js';
import { coralMinerDialog } from './coralMiner.dialog.js';
import { dianKorgseyDialog } from './dianKorgsey.dialog.js';
import { elementalMasterDialog } from './elementalMaster.dialog.js';
import { fmedalDialogs } from './fmedal.dialog.js';
import { forcebrutOrganizerDialog } from './forcebrutOrganizer.dialog.js';
import { forestGuardianDialog } from './forestGuardian.dialog.js';
import { forgeSmithDialog } from './forgeSmith.dialog.js';
import { guideMichelDialog } from './guideMichel.dialog.js';
import { gulomDialogs } from './gulom.dialog.js';
import { nicolasHulotDialog } from './hulot.dialog.js';
import { hydargolDialog } from './hydargol.dialog.js';
import { igorKabukiDecodedDialog, igorKabukiIngredientsDialog, igorKabukiIntroDialog } from './igorKabuki.dialog.js';
import { igorKabukiAuraDialog, igorKabukiBetrayalDialog } from './igorKabukiEpilogue.dialog.js';
import {
	introFallsBaoDialog,
	introFallsTaurusDialog,
	introPortDialog,
	introPortEscortDialog,
	introSwampDialog,
	introWaikikiDialog
} from './intro.dialog.js';
import { invocationDialogs } from './invoc.dialog.js';
import { jeromeKDinovilleDialog, jeromeKSteppesDialog } from './jeromeTrader.dialog.js';
import { joujouDialogs } from './joujou.dialog.js';
import { jovebozeDialog, jovebozeIslandDialog } from './joveboze.dialog.js';
import { kingDialogs } from './king.dialog.js';
import { madameXDialog } from './madameX.dialog.js';
import {
	magnetiteCitadelGuardAssaultDialog,
	magnetiteStrangeRangerDialog,
	magnetiteStrangeRangerEpilogueDialog,
	magnetiteTeamWCaptainDebriefDialog,
	magnetiteTeamWCaptainDialog,
	magnetiteTeamWCaptainWaitingDialog,
	rockyKingMagnetiteIntroDialog,
	rockyKingMagnetiteRewardDialog,
	rockyKingMagnetiteSehdDialog,
	sGardeMagnetFirstDialog
} from './magnet.dialog.js';
import { mbeginCousinDialog, mbeginPortDialog } from './mbeginJourney.dialog.js';
import { mbeginOfferDialog } from './mbeginOffer.dialog.js';
import { merguezSellerDialog } from './merguezSeller.dialog.js';
import { monislFrutoxGuardDialog, monislVegetoxGuardDialog } from './monislGuards.dialog.js';
import { monislPeaceDialogs } from './monislPeace.dialog.js';
import {
	monislHindyAfterCuzcusDialog,
	monislHindyCuzcusDialog,
	monislHindyDialog,
	monislMayincaDialog
} from './monislResearch.dialog.js';
import { monislWarDialogs } from './monislWar.dialog.js';
import { nimba2Dialogs } from './nimba2.dialog.js';
import { nimbaoDialogs } from './nimbao.dialog.js';
import { padamoineDialog } from './padamoine.dialog.js';
import { papyJoeDialog } from './papy.dialog.js';
import { professorEugeneDialog } from './prof.dialog.js';
import { requestOfficeDialog } from './requestOffice.dialog.js';
import {
	strangeRangerAfterSpyDialog,
	strangeRangerIntroDialog,
	strangeRangerRewardDialog,
	strangeRangerTechDialog
} from './rodeur.dialog.js';
import { shamanMouDialog } from './shamanMou.dialog.js';
import { mouldeurDialog, skullyEndDialog, skullyIntroDialog, skullyMissionsDialog } from './skully.dialog.js';
import { speleleologueDialog, speleleologueIceDialog } from './spelele.dialog.js';
import {
	starquestFinalDialog,
	starquestIntroDialog,
	starquestMegawolfHintDialog,
	starquestProgressHintDialog,
	starquestSkullyDialog
} from './starQuest.dialog.js';
import { strangeHippoDialog, strangePterozDialog, strangeRockyDialog } from './totems.dialog.js';
import { urmaDialog } from './urma.dialog.js';
import { venerableDialog, venerableHurtDialog } from './venerable.dialog.js';
import { wandDuelDialog } from './wandDuel.dialog.js';
import { weirdManDialog } from './weirdMan.dialog.js';
import { woundedSoldierDialog } from './woundedSoldier.dialog.js';
import { yakuziPortDebtDialog, yakuziPortIntroDialog, yakuziPortSecondBetDialog } from './yakuzi.dialog.js';
import { yakuziForgesDialog, yakuziGorgesDialog } from './yakuziChase.dialog.js';
import { yakuziTotemEggsDialog, yakuziTotemRewardDialog, yakuziTotemWaitDialog } from './yakuziKabukiTotem.dialog.js';
import { maitrZenitDialog } from './zenit.dialog.js';

export const dialogDefinitions = [
	monislHindyDialog,
	monislHindyCuzcusDialog,
	monislHindyAfterCuzcusDialog,
	...monislWarDialogs,
	...monislPeaceDialogs,
	monislMayincaDialog,
	// Intro
	introFallsBaoDialog,
	introFallsTaurusDialog,
	introPortDialog,
	introPortEscortDialog,
	introSwampDialog,
	introWaikikiDialog,
	// Clinique de Dinoville (dialogues MT)
	clinicAnnaIntroDialog,
	clinicEugeneInjectionDialog,
	clinicMichelInjectionDialog,
	clinicWineSellerDialog,
	clinicAnnaReturnDialog,
	clinicAnnaSiteDialog,
	clinicAnnaFinishedDialog,
	clinicAnnaOpeningDialog,
	clinicAnnaNewClanDialog,
	// Dinoville
	professorEugeneDialog,
	jovebozeDialog,
	jovebozeIslandDialog,
	monislFrutoxGuardDialog,
	monislVegetoxGuardDialog,
	mbeginOfferDialog,
	mbeginPortDialog,
	mbeginCousinDialog,
	padamoineDialog,
	strangeRockyDialog,
	papyJoeDialog,
	wandDuelDialog,
	woundedSoldierDialog,
	strangeRangerAfterSpyDialog,
	skullyIntroDialog,
	skullyMissionsDialog,
	skullyEndDialog,
	madameXDialog,
	maitrZenitDialog,
	// Quête Être étrange
	starquestSkullyDialog,
	starquestIntroDialog,
	starquestMegawolfHintDialog,
	starquestProgressHintDialog,
	starquestFinalDialog,
	forcebrutOrganizerDialog,
	jeromeKDinovilleDialog,
	guideMichelDialog,
	clinicAnnaServicesDialog,
	urmaDialog,
	// Quête Kabuki — Port de Prêche
	yakuziPortIntroDialog,
	yakuziPortDebtDialog,
	yakuziPortSecondBetDialog,
	// Quête Kabuki — Université
	igorKabukiIntroDialog,
	igorKabukiDecodedDialog,
	igorKabukiIngredientsDialog,
	// Iles Atlantéinées
	strangeHippoDialog,
	brocDialog,
	coralMinerDialog,
	forgeSmithDialog,
	atlanteGuardDialog,
	hydargolDialog,
	archisageDialog,
	baoBobDialog,
	baoFanDialog,
	// Quête Kabuki — Aura
	igorKabukiAuraDialog,
	igorKabukiBetrayalDialog,
	// Kabuki chase encounters
	yakuziForgesDialog,
	yakuziGorgesDialog,
	// GTC
	strangePterozDialog,
	merguezSellerDialog,
	shamanMouDialog,
	strangeRangerIntroDialog,
	strangeRangerTechDialog,
	strangeRangerRewardDialog,
	venerableDialog,
	venerableHurtDialog,
	speleleologueDialog,
	speleleologueIceDialog,
	mouldeurDialog,
	elementalMasterDialog,
	// Foret
	weirdManDialog,
	dianKorgseyDialog,
	nicolasHulotDialog,
	forestGuardianDialog,
	// Steppes
	// Quête Magnétite
	sGardeMagnetFirstDialog,
	rockyKingMagnetiteIntroDialog,
	magnetiteStrangeRangerDialog,
	magnetiteTeamWCaptainDialog,
	magnetiteTeamWCaptainWaitingDialog,
	rockyKingMagnetiteSehdDialog,
	magnetiteCitadelGuardAssaultDialog,
	magnetiteTeamWCaptainDebriefDialog,
	rockyKingMagnetiteRewardDialog,
	magnetiteStrangeRangerEpilogueDialog,
	jeromeKSteppesDialog,
	requestOfficeDialog,
	yakuziTotemRewardDialog,
	yakuziTotemWaitDialog,
	yakuziTotemEggsDialog,
	// Búsqueda de Nimbao, parte 1
	...nimbaoDialogs,
	// Segunda búsqueda de Nimbao (nimba2)
	...nimba2Dialogs,
	// Búsqueda de Caushemesh (caush), parte 1
	...caushDialogs,
	// Invocaciones (invoc): el Maestro Zenit y los NPC de cada raza
	...invocationDialogs,
	// Gulom y el Orbe Oscuro (Mundo Sombra)
	...gulomDialogs,
	// Búsqueda del Rey de Dinovilla (king): del Guardia del Rey al castillo
	...kingDialogs,
	...alzaimDialogs,
	...alzaimMissionDialogs,
	...joujouDialogs,
	// El medallón de tres ojos, el Templo Celeste y Rhubarbapapa (fmedal)
	...fmedalDialogs
];
