// Browser access is limited to the public web interfaces we support.
export const sites = {
  x: { name: "X", hosts: ["x.com"] },
  youtube: { name: "YouTube", hosts: ["www.youtube.com", "m.youtube.com", "youtube.com"] },
  facebook: { name: "Facebook", hosts: ["www.facebook.com", "m.facebook.com", "facebook.com"] },
};

// Cookie notices use the existing Web panel, with no separate feed settings.
export const guardian = "www.theguardian.com";

export function siteForHost(host) {
  if (host === guardian) return "web";
  return Object.keys(sites).find(site => sites[site].hosts.includes(host));
}

export const matches = [...Object.values(sites).flatMap(site => site.hosts), guardian].map(host => `https://${host}/*`);
