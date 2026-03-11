/** @type {import('next').NextConfig} */
const nextConfig = {
  env: {
    NOTION_TOKEN: process.env.NOTION_TOKEN,
    ANTHROPIC_API_KEY: process.env.ANTHROPIC_API_KEY
  }
};

export default nextConfig;
