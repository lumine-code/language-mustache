const { describe, beforeEach, it } = require("node:test");
const assert = require("node:assert/strict");
const path = require("path");

describe("Mustache and Handlebars Tree-sitter grammar", () => {
  beforeEach(async () => {
    await lumine.packages.activatePackage(path.resolve(__dirname, "../../..", "language-html"));
    await lumine.packages.activatePackage("language-mustache");
  });

  it("parses and highlights the sample template", async () => {
    const editor = await lumine.workspace.open(
      path.join(__dirname, "../../spec/fixtures", "sample.hbs"),
    );
    const languageMode = editor.getBuffer().getLanguageMode();
    await languageMode.ready;

    assert.equal(editor.getGrammar().scopeName, "text.html.mustache");
    assert.equal(editor.languageMode.tree.rootNode.hasError, false);
    assert.ok(
      editor
        .scopeDescriptorForBufferPosition([0, 4])
        .getScopesArray()
        .includes("comment.block.mustache"),
    );
    assert.ok(
      editor
        .scopeDescriptorForBufferPosition([8, 13])
        .getScopesArray()
        .includes("variable.other.mustache"),
    );
    assert.ok(
      editor
        .scopeDescriptorForBufferPosition([19, 6])
        .getScopesArray()
        .includes("punctuation.definition.block.begin.mustache"),
    );
  });

  it("keeps nested template text in one HTML document across a local edit", async () => {
    const editor = await lumine.workspace.open();
    editor.setGrammar(lumine.grammars.grammarForScopeName("text.html.mustache"));
    editor.setText(
      "<section>{{#if visible}}<article>{{#each items}}<b>{{name}}</b>{{/each}}</article>{{/if}}</section>",
    );
    await editor.languageMode.ready;
    await editor.languageMode.atTransactionEnd();

    const assertHTML = () => {
      const layers = editor.languageMode
        .getAllInjectionLayers()
        .filter((layer) => layer.grammar.scopeName === "text.html.basic");
      assert.equal(layers.length, 1);
      assert.equal(layers[0].tree.rootNode.hasError, false);
      const textNodes = editor.languageMode.tree.rootNode.descendantsOfType("text");
      assert.equal(textNodes.length, 6);
      assert.deepEqual(
        layers[0].getCurrentRanges().map((range) => editor.getTextInBufferRange(range)),
        textNodes.map((node) => node.text),
      );
    };
    assertHTML();

    const buffer = editor.getBuffer();
    const index = editor.getText().indexOf("<b>");
    buffer.setTextInRange(
      [buffer.positionForCharacterIndex(index), buffer.positionForCharacterIndex(index + 3)],
      '<b class="active">',
    );
    await editor.languageMode.atTransactionEnd();
    assertHTML();
    const point = buffer.positionForCharacterIndex(editor.getText().indexOf("active"));
    assert.ok(
      editor
        .scopeDescriptorForBufferPosition(point)
        .getScopesArray()
        .includes("string.quoted.double.html"),
    );
  });
});
