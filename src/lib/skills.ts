const OTHER_NAMES: Record<string, string> = {
  js: 'javascript',
  ts: 'typescript',
  golang: 'go',
  k8s: 'kubernetes',
  postgres: 'postgresql',
  amazonwebservices: 'aws',
  tailwind: 'tailwindcss',
};

/** The same key for different spellings of a skill: "React.js", "ReactJS" and "react" all become "react". */
export function skillKey(name: string) {
  const plain = name.toLowerCase().replace(/[^\p{L}\p{N}+#]/gu, '');
  return OTHER_NAMES[plain] ?? plain.replace(/(?<=.)js$/, '');
}
