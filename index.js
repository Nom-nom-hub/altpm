const https = require('https');

const packageCache = new Map();
const inFlightRequests = new Map();

function getPackageInfo(packageName) {
  if (packageCache.has(packageName)) {
    console.log(`[Cache] Hit for ${packageName}`);
    return Promise.resolve(packageCache.get(packageName));
  }

  if (inFlightRequests.has(packageName)) {
    return inFlightRequests.get(packageName);
  }

  console.log(`[Cache] Miss for ${packageName}, fetching from registry...`);

  const promise = new Promise((resolve, reject) => {
    const registryUrl = `https://registry.npmjs.org/${packageName}`;

    https.get(registryUrl, (res) => {
      if (res.statusCode !== 200) {
        console.error(`Failed to get package info for ${packageName}. Status code: ${res.statusCode}`);
        resolve(null); // Resolve with null to not fail the whole process
        return;
      }

      let data = '';
      res.on('data', (chunk) => {
        data += chunk;
      });

      res.on('end', () => {
        try {
          const packageInfo = JSON.parse(data);
          packageCache.set(packageName, packageInfo);
          resolve(packageInfo);
        } catch (e) {
          reject(e);
        } finally {
            inFlightRequests.delete(packageName);
        }
      });
    }).on('error', (err) => {
      reject(err);
      inFlightRequests.delete(packageName);
    });
  });

  inFlightRequests.set(packageName, promise);
  return promise;
}

const installedPackages = new Set();

async function install(packageName) {
  if (installedPackages.has(packageName)) {
    return;
  }
  console.log(`[Install] Start: ${packageName}`);

  const packageInfo = await getPackageInfo(packageName);

  if (!packageInfo) {
    // console.error(`Could not install ${packageName}.`);
    return;
  }

  const latestVersion = packageInfo['dist-tags'].latest;
  if (!latestVersion) {
      console.error(`Could not find latest version for ${packageName}.`);
      return;
  }
  const versionInfo = packageInfo.versions[latestVersion];

  // Add to installed packages before processing dependencies to handle circular dependencies
  installedPackages.add(packageName);
  console.log(`(Simulated) Installed ${packageName}@${latestVersion}`);

  const dependencies = versionInfo.dependencies;
  if (dependencies) {
    console.log(`Dependencies for ${packageName}:`, Object.keys(dependencies));
    const dependencyPromises = Object.keys(dependencies).map(depName => install(depName));
    await Promise.all(dependencyPromises);
  }
  console.log(`[Install] Finish: ${packageName}`);
}

async function main() {
    const packageName = process.argv[2];
    if (!packageName) {
      console.error('Please provide a package name.');
      process.exit(1);
    }

    await install(packageName);
}

main().catch(err => {
    console.error('An unexpected error occurred:', err);
    process.exit(1);
});
