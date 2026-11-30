export const trySendEmail = async (
  send,
  context,
  log = (message) => process.stderr.write(`${message}\n`)
) => {
  try {
    await send();
    return true;
  } catch (error) {
    const code = /^[A-Z0-9_]+$/.test(error?.code || '') ? error.code : 'UNKNOWN';
    log(`[Email] ${context} failed (${code})`);
    return false;
  }
};