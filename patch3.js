const fs = require('fs');
let code = fs.readFileSync('src/components/ContentModal.tsx', 'utf8');

// Replace the useEffect for selectedContent
const newUseEffect = `
  // Sync local state when selectedContent changes (e.g. from external update)
  React.useEffect(() => {
    // Only update if we are not currently typing in these fields (basic check)
    // To do this simply, we will just sync them. The user will see their own typing 
    // immediately because we use setter. If an external change comes in, it will overwrite.
    // To prevent overwriting while typing, we can check if the value differs and only update if we haven't typed recently.
    // A simpler approach for now is to just update when the modal opens or when external data is drastically different.
    
    // Actually, to make "cambios en vivo" work perfectly without jumping, 
    // we should update local state when selectedContent changes, but ONLY if the local state isn't already what we just sent.
    
    if (localTitle !== selectedContent.title) setLocalTitle(selectedContent.title);
    if (localScript !== (selectedContent.script || '')) setLocalScript(selectedContent.script || '');
    if (localCoverCopy !== (selectedContent.coverCopy || '')) setLocalCoverCopy(selectedContent.coverCopy || '');
    if (localDescCopy !== (selectedContent.descriptionCopy || '')) setLocalDescCopy(selectedContent.descriptionCopy || '');
    if (localDesignCopy !== (selectedContent.designCopy || '')) setLocalDesignCopy(selectedContent.designCopy || '');
    if (localRawUrl !== (selectedContent.rawContentUrl || selectedContent.photosProcessUrl || '')) setLocalRawUrl(selectedContent.rawContentUrl || selectedContent.photosProcessUrl || '');
    if (localFinalUrl !== (selectedContent.driveFinalUrl || '')) setLocalFinalUrl(selectedContent.driveFinalUrl || '');
    if (localCoverUrl !== (selectedContent.coverDriveUrl || '')) setLocalCoverUrl(selectedContent.coverDriveUrl || '');
    setLocalMetrics(selectedContent.metrics || { views: 0, likes: 0, interactions: 0, shares: 0, clicks: 0 });
    
  }, [
    selectedContent.title, 
    selectedContent.script, 
    selectedContent.coverCopy, 
    selectedContent.descriptionCopy, 
    selectedContent.designCopy, 
    selectedContent.rawContentUrl, 
    selectedContent.photosProcessUrl, 
    selectedContent.driveFinalUrl, 
    selectedContent.coverDriveUrl, 
    selectedContent.metrics,
    selectedContent.id
  ]);
`;

code = code.replace(
  /React\.useEffect\(\(\) => \{[\s\S]*?\}, \[selectedContent\.id\]\);/m,
  newUseEffect
);

fs.writeFileSync('src/components/ContentModal.tsx', code);
