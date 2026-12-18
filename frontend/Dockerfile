FROM node:22-bookworm-slim

# Install pnpm globally
RUN npm install -g pnpm@10.23.0

WORKDIR /app

# Copy package files
COPY package.json pnpm-lock.yaml ./

# Install dependencies using pnpm
RUN pnpm install --frozen-lockfile

# Copy the rest of the app
COPY . .

EXPOSE 3001

# Start dev server
CMD ["pnpm", "start"]
