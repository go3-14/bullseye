/** The arcade look is dark only, whatever the phone is set to. Components keep `dark:` styles working. */
export function applyColorScheme() {
  document.documentElement.classList.add("dark");
}
