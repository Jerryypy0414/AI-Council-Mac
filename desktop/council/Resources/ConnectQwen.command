#!/bin/zsh -f
path=(/opt/homebrew/bin /usr/local/bin "$HOME/.local/bin" "$HOME/.grok/bin" "$HOME/.npm-global/bin"
      "$HOME/.volta/bin" "$HOME/.bun/bin" "$HOME/Library/pnpm" "$HOME/.local/share/pnpm"
      "$HOME/.asdf/shims" "$HOME"/.nvm/versions/node/v<->.<->.<->/bin(N/nOn) /usr/bin /bin /usr/sbin /sbin)
export PATH
unset OPENAI_API_KEY QWEN_API_KEY DASHSCOPE_API_KEY
cd "$(mktemp -d -t council-qwen)" || exit
printf '\nOpen /auth in Qwen Code and choose your Qwen account. Return to AI Council when signed in.\n\n'
exec qwen
