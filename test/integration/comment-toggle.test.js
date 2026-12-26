const { describe, beforeEach, afterEach, it } = require("node:test");
const assert = require("node:assert/strict");
describe("Mustache comment toggling", () => {
  let editor;

  beforeEach(async (t) => {
    for (const method of ["openExternal", "openPath", "showItemInFolder", "openApplication"])
      t.mock.method(lumine.shell, method, async () => {});
    t.mock.method(lumine.application, "openWindow", async () => {});
    await lumine.packages.activatePackage("language-source");
    await lumine.packages.activatePackage("language-html");
    await lumine.packages.activatePackage("language-javascript");
    await lumine.packages.activatePackage("language-css");
    await lumine.packages.activatePackage("language-mustache");
    editor = await lumine.workspace.open();
    editor.setGrammar(lumine.grammars.grammarForScopeName("text.html.mustache"));
  });

  afterEach(() => editor?.destroy());

  it("keeps native template metadata when HTML and generic source settings are active", async () => {
    editor.setText("{{value}}");
    await editor.whenGrammarSettled();
    assert.deepEqual(await editor.getCommentDelimitersForBufferPosition([0, 0]), {
      line: undefined,
      block: ["{{!--", "--}}"],
    });
    await editor.toggleLineCommentsForBufferRows(0, 0);
    assert.equal(editor.getText(), "{{!-- {{value}} --}}");
    await editor.whenGrammarSettled();
    assert.equal(editor.languageMode.tree.rootNode.descendantsOfType("comment").length, 1);
    await editor.toggleLineCommentsForBufferRows(0, 0);
    assert.equal(editor.getText(), "{{value}}");
  });

  it("preserves JavaScript and CSS comment policies in embedded script and style bodies", async () => {
    for (const [source, scope, line, block] of [
      ["<script>\nconst value = 1;\n</script>", "source.js", "//", ["/*", "*/"]],
      ["<style>\na { color: red; }\n</style>", "source.css", undefined, ["/*", "*/"]],
    ]) {
      editor.setText(source);
      await editor.whenGrammarSettled();
      assert.ok(editor.scopeDescriptorForBufferPosition([1, 1]).getScopesArray().includes(scope));
      assert.deepEqual(await editor.getCommentDelimitersForBufferPosition([1, 1]), { line, block });
      await editor.toggleLineCommentsForBufferRows(1, 1);
      assert.match(editor.lineTextForBufferRow(1), new RegExp(line ? /^\/\// : /^\/\*/));
      await editor.toggleLineCommentsForBufferRows(1, 1);
      assert.equal(editor.getText(), source);
    }
  });

  it("creates a complete native comment and removes both delimiters on a second toggle", async () => {
    editor.setText("Hello");
    await editor.languageMode.ready;
    editor.toggleLineCommentsInSelection();
    assert.equal(editor.getText(), "{{!-- Hello --}}");
    await editor.languageMode.atTransactionEnd();
    assert.equal(editor.languageMode.tree.rootNode.hasError, false);
    assert.equal(editor.languageMode.tree.rootNode.descendantsOfType("comment").length, 1);
    editor.toggleLineCommentsInSelection();
    assert.equal(editor.getText(), "Hello");
  });

  it("comments the complete template expression and following text", async () => {
    editor.setText("{{name}} tail");
    await editor.languageMode.ready;
    editor.toggleLineCommentsInSelection();
    assert.equal(editor.getText(), "{{!-- {{name}} tail --}}");
    await editor.languageMode.atTransactionEnd();
    assert.equal(editor.languageMode.tree.rootNode.hasError, false);
    const comments = editor.languageMode.tree.rootNode.descendantsOfType("comment");
    assert.equal(comments.length, 1);
    assert.equal(comments[0].text, editor.getText());
    editor.toggleLineCommentsInSelection();
    assert.equal(editor.getText(), "{{name}} tail");
  });

  it("keeps an ordinary complete template comment valid", async () => {
    editor.setText("{{! note }}\n{{name}}");
    await editor.languageMode.ready;
    await editor.languageMode.atTransactionEnd();
    assert.equal(editor.languageMode.tree.rootNode.hasError, false);
    assert.equal(editor.languageMode.tree.rootNode.descendantsOfType("comment").length, 1);
  });
});
