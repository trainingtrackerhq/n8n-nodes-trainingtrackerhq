import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { TrainingTrackerHq } = require('../dist/nodes/TrainingTrackerHq/TrainingTrackerHq.node.js');
const { TrainingTrackerHqApi } = require('../dist/credentials/TrainingTrackerHqApi.credentials.js');

function createMockContext(params, httpHandler) {
	const requests = [];
	return {
		requests,
		getInputData: () => [{ json: {} }],
		getNodeParameter: (name, _index, fallback) =>
			name in params ? params[name] : fallback,
		getNode: () => ({ name: 'TrainingTrackerHQ', type: 'n8n-nodes-trainingtrackerhq.trainingTrackerHq' }),
		continueOnFail: () => false,
		helpers: {
			httpRequestWithAuthentication: async (_credName, options) => {
				requests.push(options);
				return httpHandler(options);
			},
		},
	};
}

test('credential configures Bearer header and /me test endpoint', () => {
	const cred = new TrainingTrackerHqApi();
	assert.equal(cred.name, 'trainingTrackerHqApi');
	assert.equal(cred.test.request.url, '/me');
	assert.equal(cred.authenticate.properties.headers.Authorization, '=Bearer {{$credentials.apiKey}}');
});

test('expiringCertification:getAll paginates with cursor when returnAll is true', async () => {
	const node = new TrainingTrackerHq();
	const ctx = createMockContext(
		{
			resource: 'expiringCertification',
			operation: 'getAll',
			days: 30,
			includeExpired: true,
			returnAll: true,
		},
		(opts) => {
			if (!opts.qs.cursor) {
				return {
					data: [{ id: 'rec-1:2026-12-10', employeeName: 'Maria Chen' }],
					meta: { nextCursor: '2026-12-10:rec-1' },
				};
			}
			return {
				data: [{ id: 'rec-2:2026-12-14', employeeName: 'David Alvarez' }],
				meta: { nextCursor: null },
			};
		},
	);

	const [output] = await node.execute.call(ctx);
	assert.equal(ctx.requests.length, 2);
	assert.equal(ctx.requests[0].qs.includeExpired, 'true');
	assert.equal(ctx.requests[1].qs.cursor, '2026-12-10:rec-1');
	assert.deepEqual(
		output.map((item) => item.json.id),
		['rec-1:2026-12-10', 'rec-2:2026-12-14'],
	);
});

test('employee:findByEmail sends active=true by default', async () => {
	const node = new TrainingTrackerHq();
	const ctx = createMockContext(
		{
			resource: 'employee',
			operation: 'findByEmail',
			email: ' maria.chen@northstarsafety.example ',
			includeInactive: false,
		},
		() => ({
			data: [{ id: 'emp-1', name: 'Maria Chen' }],
		}),
	);

	const [output] = await node.execute.call(ctx);
	assert.equal(ctx.requests[0].qs.email, 'maria.chen@northstarsafety.example');
	assert.equal(ctx.requests[0].qs.active, 'true');
	assert.equal(output[0].json.name, 'Maria Chen');
});

test('trainingCompletion:create normalizes ISO dates and merges replayed flag', async () => {
	const node = new TrainingTrackerHq();
	const ctx = createMockContext(
		{
			resource: 'trainingCompletion',
			operation: 'create',
			employeeLookup: 'email',
			employeeEmail: 'maria.chen@northstarsafety.example',
			trainingItemLookup: 'name',
			trainingItemName: 'OSHA 10-Hour Safety',
			completedOn: '2026-12-04T18:00:00Z',
			additionalFields: {
				expiresOn: '2027-12-04T00:00:00Z',
				trainingHours: 10,
				requestId: 'n8n-exec-42',
			},
		},
		() => ({
			data: { id: 'rec-99', employeeName: 'Maria Chen', approvalStatus: 'approved' },
			replayed: true,
		}),
	);

	const [output] = await node.execute.call(ctx);
	assert.deepEqual(ctx.requests[0].body, {
		completedOn: '2026-12-04',
		employeeEmail: 'maria.chen@northstarsafety.example',
		trainingItemName: 'OSHA 10-Hour Safety',
		expiresOn: '2027-12-04',
		requestId: 'n8n-exec-42',
		trainingHours: 10,
	});
	assert.equal(output[0].json.id, 'rec-99');
	assert.equal(output[0].json.replayed, true);
});

test('loadOptions getActiveTrainingItems filters out inactive records', async () => {
	const node = new TrainingTrackerHq();
	const ctx = createMockContext({}, () => ({
		data: [
			{ id: 'item-1', name: 'OSHA 10-Hour Safety', active: 1 },
			{ id: 'item-2', name: 'Retired Course', active: 0 },
		],
		meta: { nextCursor: null },
	}));

	const options = await node.methods.loadOptions.getActiveTrainingItems.call(ctx);
	assert.deepEqual(options, [{ name: 'OSHA 10-Hour Safety', value: 'item-1' }]);
});
