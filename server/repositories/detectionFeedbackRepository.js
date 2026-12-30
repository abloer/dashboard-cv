const fs = require("node:fs");
const path = require("node:path");
const { randomUUID } = require("node:crypto");

// All reads and writes are synchronous, so a read-modify-write cannot interleave
// with another request in the same process; rename keeps the file whole on a crash.
const createJsonDetectionFeedbackRepository = ({ filePath }) => {
  if (!filePath) {
    throw new Error("filePath is required.");
  }

  const list = () => {
    if (!fs.existsSync(filePath)) {
      return [];
    }
    const parsed = JSON.parse(fs.readFileSync(filePath, "utf8"));
    if (!Array.isArray(parsed)) {
      throw new Error("Detection feedback store is not an array.");
    }
    return parsed;
  };

  const write = (items) => {
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    const tempPath = `${filePath}.${process.pid}.${randomUUID()}.tmp`;
    fs.writeFileSync(tempPath, `${JSON.stringify(items, null, 2)}\n`, { mode: 0o600 });
    fs.renameSync(tempPath, filePath);
  };

  return {
    list,

    upsert(entry) {
      const items = list();
      const existing = items.find((item) => item.id === entry.id);
      const committed = {
        ...entry,
        createdAt: existing?.createdAt || entry.updatedAt,
      };
      write([committed, ...items.filter((item) => item.id !== entry.id)]);
      return committed;
    },

    remove(id) {
      const items = list();
      const remaining = items.filter((item) => item.id !== id);
      if (remaining.length === items.length) {
        return false;
      }
      write(remaining);
      return true;
    },
  };
};

module.exports = { createJsonDetectionFeedbackRepository };
