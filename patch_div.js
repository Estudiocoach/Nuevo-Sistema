const fs = require('fs');
let code = fs.readFileSync('src/components/ContentPlanningModule.tsx', 'utf8');

const oldCode = `        </button>
      </div>

      <div className="flex flex-col gap-3">`;

const newCode = `        </button>
        </div>
      </div>

      <div className="flex flex-col gap-3">`;

code = code.replace(oldCode, newCode);
fs.writeFileSync('src/components/ContentPlanningModule.tsx', code);
