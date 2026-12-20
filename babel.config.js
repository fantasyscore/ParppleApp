module.exports = (api) => {
  // Release builds (Metro bundles them with the "production" Babel env): console.log / info / debug calls are taken
  // out. On a busy chat they ran for every socket event and slowed the JS thread. console.warn and console.error stay.
  // api.env() also tells Babel's cache that this config depends on the env, so dev and release never mix.
  const isProduction = api.env('production');

  return {
    presets: ['module:@react-native/babel-preset'],
    plugins: [
      ...(isProduction ? [['transform-remove-console', { exclude: ['error', 'warn'] }]] : []),
      // Reanimated 4.x: this is the canonical worklets plugin.
      // Do NOT also add 'react-native-reanimated/plugin' — it is an alias of
      // this exact module and Babel will report a duplicate plugin.
      'react-native-worklets/plugin', // MUST be last
    ],
  };
};
