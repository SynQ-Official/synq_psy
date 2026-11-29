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

/** Source dictionary. Each namespace lives in its own file so features can be translated independently. */
export const en = { common, nav, auth, shell, overview, patientCreate, alerts, patients, patientProfile, schedule, documentation, progress, inbox, parentLibrary } as const;
