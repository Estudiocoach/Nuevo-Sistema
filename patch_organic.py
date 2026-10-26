import re

with open('src/components/OrganicFollowUpModule.tsx', 'r') as f:
    content = f.read()

# 1. Fix isCon logic
old_is_con = "const isCon = followers.some(f => f.username.toLowerCase() === item.username.toLowerCase() && f.totalScore > 0);"
new_is_con = "const isCon = item.status === 'converted' || followers.some(f => f.username.toLowerCase() === item.username.toLowerCase() && f.totalScore > 0);"
content = content.replace(old_is_con, new_is_con)

with open('src/components/OrganicFollowUpModule.tsx', 'w') as f:
    f.write(content)
