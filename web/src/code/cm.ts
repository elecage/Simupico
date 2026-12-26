// The CodeMirror set-up for MicroPython.
import { acceptCompletion, autocompletion, closeBrackets, closeBracketsKeymap, completeFromList, completionKeymap, type Completion } from "@codemirror/autocomplete";
import { defaultKeymap, history, historyKeymap, indentLess, indentMore, insertTab } from "@codemirror/commands";
import { python } from "@codemirror/lang-python";
import { bracketMatching, HighlightStyle, indentOnInput, indentUnit, syntaxHighlighting } from "@codemirror/language";
import { highlightSelectionMatches, searchKeymap } from "@codemirror/search";
import { EditorState, StateEffect, StateField, type Extension } from "@codemirror/state";
import { Decoration, drawSelection, EditorView, highlightActiveLine, highlightActiveLineGutter, highlightSpecialChars, keymap, lineNumbers, type DecorationSet } from "@codemirror/view";
import { tags } from "@lezer/highlight";

const WORDS: [Completion["type"], string][] = [
  ["class", "Pin PWM ADC I2C SoftI2C SPI SoftSPI UART Timer RTC WDT Partition NeoPixel framebuf"],
  ["namespace", "machine time sys os gc math json random struct asyncio neopixel dht onewire ds18x20 ssd1306 sdcard micropython array collections rp2"],
  ["function", "sleep sleep_ms sleep_us ticks_ms ticks_us ticks_diff ticks_add time_pulse_us freq reset deepsleep lightsleep unique_id disable_irq enable_irq mem_free collect"],
  ["method", "value on off toggle irq init deinit duty_u16 duty_ns read_u16 readfrom writeto readfrom_mem writeto_mem scan readinto write_readinto readline any flush fill text pixel hline vline line rect show blit"],
  ["constant", "OUT IN OPEN_DRAIN PULL_UP PULL_DOWN IRQ_RISING IRQ_FALLING PERIODIC ONE_SHOT"],
];
const micropython = completeFromList(WORDS.flatMap(([type, words]) => words.split(" ").map((label) => ({ label, type, boost: -1 }))));

const colors = HighlightStyle.define([
  { tag: [tags.keyword, tags.operatorKeyword], color: "var(--hl-keyword)" },
  { tag: [tags.string, tags.special(tags.string)], color: "var(--hl-string)" },
  { tag: tags.comment, color: "var(--hl-comment)" },
  { tag: [tags.number, tags.bool, tags.null], color: "var(--hl-number)" },
  { tag: [tags.definition(tags.variableName), tags.function(tags.variableName), tags.className], color: "var(--hl-name)" },
  { tag: tags.invalid, color: "var(--danger)" },
]);

/** Marks the line a traceback named (1-based), or none. */
export const markLine = StateEffect.define<number | null>();
const marked = StateField.define<DecorationSet>({
  create: () => Decoration.none,
  update(value, tr) {
    // Changing the text is the answer to the error.
    if (tr.docChanged) value = Decoration.none;
    for (const e of tr.effects) {
      if (!e.is(markLine)) continue;
      value =
        e.value && e.value <= tr.state.doc.lines
          ? Decoration.set([Decoration.line({ class: "cm-error-line" }).range(tr.state.doc.line(e.value).from)])
          : Decoration.none;
    }
    return value;
  },
  provide: (f) => EditorView.decorations.from(f),
});

/** Tab at a word's end takes the completion; else four spaces, or a block's indentation. */
const tab = {
  key: "Tab",
  run: (view: EditorView) => acceptCompletion(view) || (view.state.selection.ranges.some((r) => !r.empty) ? indentMore(view) : insertTab(view)),
  shift: indentLess,
};

export const editorSetup = (label: string): Extension[] => [
  lineNumbers(),
  highlightActiveLineGutter(),
  highlightSpecialChars(),
  history(),
  drawSelection(),
  EditorState.allowMultipleSelections.of(true),
  indentOnInput(),
  indentUnit.of("    "),
  EditorState.tabSize.of(4),
  bracketMatching(),
  closeBrackets(),
  autocompletion(),
  highlightActiveLine(),
  highlightSelectionMatches(),
  python(),
  EditorState.languageData.of(() => [{ autocomplete: micropython }]),
  syntaxHighlighting(colors),
  marked,
  keymap.of([tab, ...closeBracketsKeymap, ...defaultKeymap, ...searchKeymap, ...historyKeymap, ...completionKeymap]),
  EditorView.contentAttributes.of({ "aria-label": label, autocapitalize: "off", autocorrect: "off", spellcheck: "false" }),
];
