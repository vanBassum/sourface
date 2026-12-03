/** YAML files are parsed at build time (see the yaml plugin in vite.config.ts); what they hold is checked where they are read. */
declare module '*.yaml' {
  const data: unknown;
  export default data;
}
