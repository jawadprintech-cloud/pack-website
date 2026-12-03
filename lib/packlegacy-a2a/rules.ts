// Policies and guides for A2A answers. The policy note and guides are the MCP server's own, so both give the same answers.
import { businessRules } from '@/lib/packlegacy-mcp/business';
import { configuredSiteUrl } from '@/lib/packlegacy-mcp/config';
import { getGuide } from '@/lib/packlegacy-mcp/guides';

const site = configuredSiteUrl();
const policy = businessRules(site);

export const rules = {
  source: `Pack Legacy owner requirements (${policy.policy_revision})`,
  rules: [
    'Only name, email and phone are required to submit a customer-requested enquiry.',
    'Packaging specifications, quantity, design instructions and artwork are optional.',
    'Custom boxes have no minimum order, so a customer may request one. Custom mylar bags start at 500 units and custom paper bags at 100 units. Confirm other minimums with sales.',
    'Free design support uses the same enquiry.',
    'Published starting prices are indicative. Sales handles specifications, pricing and follow-up.',
    policy.note,
  ],
  next_action: 'submit_quote_request',
};

export const guides = {
  quote_requirements: getGuide('quote_requirements', site).content,
  materials_finishes: getGuide('materials_finishes', site).content,
};
