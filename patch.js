const fs = require('fs');
let code = fs.readFileSync('src/components/ContentModal.tsx', 'utf8');

// add typingTimeoutRef
code = code.replace(
  "const [localMetrics, setLocalMetrics] = React.useState",
  "const typingTimeoutRef = React.useRef<{[key: string]: NodeJS.Timeout}>({});\n  const [localMetrics, setLocalMetrics] = React.useState"
);

// add handleLiveChange
const handleLiveChangeCode = `
  const handleLiveChange = (field: keyof CalendarContent, value: string, setter: (val: string) => void) => {
    setter(value);
    if (typingTimeoutRef.current[field]) clearTimeout(typingTimeoutRef.current[field]);
    typingTimeoutRef.current[field] = setTimeout(() => {
      updateContentField(selectedContent.id, field, value);
    }, 500);
  };
`;
code = code.replace(
  "const handleBlur = (field: keyof CalendarContent, value: any) => {",
  handleLiveChangeCode + "\n  const handleBlur = (field: keyof CalendarContent, value: any) => {"
);

// update title input
code = code.replace(
  /onChange=\{\(e\) => setLocalTitle\(e.target.value\)\}/g,
  "onChange={(e) => handleLiveChange('title', e.target.value, setLocalTitle)}"
);

// update script textarea
code = code.replace(
  /onChange=\{\(e\) => setLocalScript\(e.target.value\)\}/g,
  "onChange={(e) => handleLiveChange('script', e.target.value, setLocalScript)}"
);

// update coverCopy textarea
code = code.replace(
  /onChange=\{\(e\) => setLocalCoverCopy\(e.target.value\)\}/g,
  "onChange={(e) => handleLiveChange('coverCopy', e.target.value, setLocalCoverCopy)}"
);

// update descCopy textarea
code = code.replace(
  /onChange=\{\(e\) => setLocalDescCopy\(e.target.value\)\}/g,
  "onChange={(e) => handleLiveChange('descriptionCopy', e.target.value, setLocalDescCopy)}"
);

// update designCopy textarea
code = code.replace(
  /onChange=\{\(e\) => setLocalDesignCopy\(e.target.value\)\}/g,
  "onChange={(e) => handleLiveChange('designCopy', e.target.value, setLocalDesignCopy)}"
);

fs.writeFileSync('src/components/ContentModal.tsx', code);
