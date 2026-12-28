/** Messages passed to `new Notice(...)`, oldest first. */
export const notices = [];

export class Notice {
  /** @param {string} message */
  constructor(message) {
    this.message = message;
    notices.push(message);
  }
}

export class Plugin {
  /**
   * @param {object} app
   * @param {object} manifest
   */
  constructor(app, manifest) {
    this.app = app;
    this.manifest = manifest;
    /** @type {Map<string, object>} */
    this.commands = new Map();
    /** @type {{ icon: string, title: string, callback: () => unknown }[]} */
    this.ribbonIcons = [];
    /** @type {object[]} */
    this.panels = [];
    /** @type {object[]} */
    this.settingTabs = [];
    /** @type {object[]} */
    this.events = [];
    this.data = undefined;
    this.saved = [];
  }

  /** @param {object} command */
  addCommand(command) {
    this.commands.set(command.id, command);
    return command;
  }

  addRibbonIcon(icon, title, callback) {
    this.ribbonIcons.push({ icon, title, callback });
  }

  addPanel(options) {
    const handle = {
      options,
      refreshes: 0,
      shown: 0,
      refresh() {
        handle.refreshes += 1;
      },
      show() {
        handle.shown += 1;
      },
    };
    this.panels.push(handle);
    return handle;
  }

  addSettingTab(options) {
    const handle = {
      options,
      refreshes: 0,
      refresh() {
        handle.refreshes += 1;
      },
    };
    this.settingTabs.push(handle);
    return handle;
  }

  registerEvent(ref) {
    this.events.push(ref);
    return ref;
  }

  async loadData() {
    return this.data === undefined ? null : this.data;
  }

  async saveData(data) {
    this.saved.push(data);
  }
}

const element = (type, fields) => ({ type, ...fields });

export const ui = {
  column: (children, options) => element("column", { children, options }),
  row: (children, options) => element("row", { children, options }),
  heading: (text) => element("heading", { text }),
  text: (text, options) => element("text", { text, options }),
  markdown: (source) => element("markdown", { source }),
  button: (label, onClick, options) => element("button", { label, onClick, options }),
  list: (items, options) => element("list", { items, options }),
  separator: () => element("separator", {}),
  empty: (text) => element("empty", { text }),
  setting: (name, control, options) => element("setting", { name, control, options }),
  toggle: (value, onChange) => element("toggle", { value, onChange }),
  textInput: (value, onChange, options) => element("textInput", { value, onChange, options }),
  textArea: (value, onChange, options) => element("textArea", { value, onChange, options }),
  numberInput: (value, onChange, options) => element("numberInput", { value, onChange, options }),
  dropdown: (value, options, onChange) => element("dropdown", { value, options, onChange }),
  dock: (body, footer, header) => element("dock", { body, footer, header }),
};
