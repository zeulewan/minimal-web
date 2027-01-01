import { css } from "@codemirror/lang-css";
import CodeMirror from "@uiw/react-codemirror";
import { useCallback } from "react";
import { KeyCustomCss } from "../../../storage-keys";
import { useStorageState } from "../../utilities/useStorageKeyState";

const extensions = [css()];

export default function AdvancedSection() {
  const [text, setText] = useStorageState(KeyCustomCss);
  const onChange = useCallback(
    (value) => {
      // CodeMirror also fires onChange when applying external updates.
      if (text !== value) setText(value);
    },
    [text, setText],
  );

  return (
    <section>
      <h2 className="font-semibold">Custom CSS for X</h2>
      <p className="hint mb-3">Styles apply to X. Clear the editor to remove them.</p>
      <CodeMirror
        theme={window.matchMedia?.("(prefers-color-scheme: dark)").matches ? "dark" : "light"}
        value={text}
        placeholder="/* Write CSS here */"
        height="300px"
        extensions={extensions}
        onChange={onChange}
        indentWithTab={false}
        onCreateEditor={(editor) => editor.contentDOM.setAttribute("aria-label", "Custom CSS")}
      />
    </section>
  );
}
