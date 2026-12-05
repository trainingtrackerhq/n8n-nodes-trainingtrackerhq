import type {
	IAuthenticateGeneric,
	Icon,
	ICredentialTestRequest,
	ICredentialType,
	INodeProperties,
} from 'n8n-workflow';

export class TrainingTrackerHqApi implements ICredentialType {
	name = 'trainingTrackerHqApi';

	displayName = 'TrainingTrackerHQ API';

	icon: Icon = {
		light: 'file:../nodes/TrainingTrackerHq/trainingtrackerhq.svg',
		dark: 'file:../nodes/TrainingTrackerHq/trainingtrackerhq.dark.svg',
	};

	documentationUrl = 'https://trainingtrackerhq.com/integrations/zapier';

	properties: INodeProperties[] = [
		{
			displayName: 'API Key',
			name: 'apiKey',
			type: 'string',
			typeOptions: {
				password: true,
			},
			default: '',
			required: true,
			description:
				'Workspace Bearer API key (starts with tthq_live_) created under Studio -> Settings -> Integrations',
		},
	];

	authenticate: IAuthenticateGeneric = {
		type: 'generic',
		properties: {
			headers: {
				Authorization: '=Bearer {{$credentials.apiKey}}',
				Accept: 'application/json',
			},
		},
	};

	test: ICredentialTestRequest = {
		request: {
			baseURL: 'https://trainingtrackerhq.com/api/v1',
			url: '/me',
			method: 'GET',
		},
	};
}
