// Every English dictionary, merged. A key may appear in more than one group
// only with the same English (test/i18n.test.ts checks).
import { APP } from "./app.ts";
import { BOOK } from "./book.ts";
import { LESSONS } from "./lessons.ts";
import { LESSONS_LATER } from "./lessons-later.ts";
import { NET } from "./net.ts";
import { PARTS } from "./parts.ts";
import { RFID } from "./rfid.ts";
import { TFT } from "./tft.ts";
import { TIER10 } from "./tier10.ts";
import { TIER11 } from "./tier11.ts";
import { TIER12 } from "./tier12.ts";
import { THERMOCOUPLE } from "./thermocouple.ts";

export const GROUPS: Record<string, Record<string, string>> = { APP, BOOK, LESSONS, LESSONS_LATER, NET, PARTS, RFID, TFT, THERMOCOUPLE, TIER10, TIER11, TIER12 };
export const EN: Record<string, string> = Object.assign({}, ...Object.values(GROUPS));
