const path = require('path');
const fs = require('fs');

function loadGatewayConfig(configDirectory) {
  fs.mkdirSync(configDirectory, { recursive: true });

  const configPath = path.join(configDirectory, 'gateway-client.json');

  const defaults = {
    runGateway: false,
    gatewayAddress: '',
  };

  if (!fs.existsSync(configPath)) {
    fs.writeFileSync(configPath, JSON.stringify(defaults, null, 2), 'utf8');

    console.log('[Eithermall POS] Created gateway config:', configPath);

    return defaults;
  }

  try {
    const config = JSON.parse(fs.readFileSync(configPath, 'utf8'));

    console.log('[Eithermall POS] Reading gateway config:', configPath);

    return {
      runGateway: config.runGateway === true,
      gatewayAddress:
        typeof config.gatewayAddress === 'string' ? config.gatewayAddress.trim() : '',
    };
  } catch {
    throw new Error(`Invalid gateway configuration: ${configPath}`);
  }
}

module.exports = { loadGatewayConfig };
