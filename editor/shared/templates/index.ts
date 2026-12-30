import type { BoxTemplate } from "../template-types";
import mailer from "./mailer-box.json";
import magnetic from "./magnetic-closure-box.json";
import rte from "./reverse-tuck-end.json";
import ste from "./straight-tuck-end.json";
import twoPiece from "./two-piece-box.json";
import burger from "./burger-box.json";
import fry from "./french-fry-box.json";
import pillow from "./pillow-box.json";
import foodTray from "./food-tray.json";
import mylarBag from "./mylar-bag.json";
import paperBag from "./paper-bag.json";
import polyMailer from "./poly-mailer.json";
import toyBox from "./toy-box.json";
import cigarette from "./cigarette-box.json";
import hangTab from "./hang-tab.json";
import sealEnd from "./seal-end-box.json";
import mailerNoDust from "./mailer-box-without-dust-flaps.json";
import drawer from "./drawer-box.json";
import gable from "./gable-box.json";
import traySleeve from "./tray-sleeve-box.json";
import bookStyle from "./book-style-box.json";
import perforatedDisplay from "./perforated-display-box.json";
import gift from "./gift-box.json";
import flatPouch from "./flat-pouch.json";
import spoutPouch from "./spout-pouch.json";
import coffeeBag from "./coffee-bag.json";
import flatBottomPouch from "./flat-bottom-pouch.json";
import standUpPouch from "./stand-up-pouch.json";
import cardboardBag from "./cardboard-bag.json";
import bakeryWindow from "./bakery-box-with-window.json";
import bakery from "./bakery-box.json";
import shoulderNeck from "./shoulder-neck-box.json";
import autoLock from "./auto-lock-bottom-box.json";

/**
 * Bundled box styles. To add a style permanently, drop a JSON file in this
 * folder and list it here — or add it at runtime from the admin panel
 * (Admin → Box Templates), which needs no rebuild at all.
 */
export const BUILTIN_TEMPLATES: BoxTemplate[] = [
  // Same order as the reference studio, then our additional styles.
  mailer,
  magnetic,
  rte,
  ste,
  autoLock,
  gable,
  twoPiece,
  shoulderNeck,
  drawer,
  pillow,
  burger,
  fry,
  bakery,
  bakeryWindow,
  cardboardBag,
  standUpPouch,
  flatBottomPouch,
  coffeeBag,
  spoutPouch,
  flatPouch,
  mailerNoDust,
  polyMailer,
  sealEnd,
  perforatedDisplay,
  cigarette,
  toyBox,
  traySleeve,
  hangTab,
  bookStyle,
  gift,
  foodTray,
  paperBag,
  mylarBag,
] as BoxTemplate[];
