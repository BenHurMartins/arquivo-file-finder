module.exports = {
  webpack: (config) => {
    // Tell webpack to skip bundling these — Node will require() them at runtime
    config.externals = {
      ...config.externals,
      'pdfjs-dist/legacy/build/pdf.js': 'commonjs pdfjs-dist/legacy/build/pdf.js',
      'better-sqlite3': 'commonjs better-sqlite3',
      'tesseract.js': 'commonjs tesseract.js',
    };
    return config;
  },
};
