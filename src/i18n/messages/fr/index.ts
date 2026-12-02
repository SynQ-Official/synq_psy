import type { Shape } from "@/i18n/translate";
import type { en } from "@/i18n/messages/en";
import { auth } from "./auth";
import { common } from "./common";
import { nav } from "./nav";
import { overview } from "./overview";
import { patientCreate } from "./patientCreate";
import { shell } from "./shell";
import { alerts } from "./alerts";
import { patients } from "./patients";
import { patientProfile } from "./patientProfile";
import { schedule } from "./schedule";
import { documentation } from "./documentation";
import { progress } from "./progress";
import { inbox } from "./inbox";
import { parentLibrary } from "./parentLibrary";

/** Clinical wording stays descriptive and non-diagnostic (« parcours », « alerte rapportée »). */
export const fr: Shape<typeof en> = { common, nav, auth, shell, overview, patientCreate, alerts, patients, patientProfile, schedule, documentation, progress, inbox, parentLibrary };
