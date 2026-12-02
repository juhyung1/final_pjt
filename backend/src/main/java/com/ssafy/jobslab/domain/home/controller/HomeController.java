package com.ssafy.jobslab.domain.home.controller;

import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.ssafy.jobslab.domain.home.dto.HomeDtos.HomeResponse;
import com.ssafy.jobslab.domain.home.service.HomeService;
import com.ssafy.jobslab.global.auth.CurrentUser;

/** JL12 GET /api/home. 회원 전용(비로그인 401). */
@RestController
@RequestMapping("/api/home")
public class HomeController {

	private final HomeService service;
	private final CurrentUser currentUser;

	public HomeController(HomeService service, CurrentUser currentUser) {
		this.service = service;
		this.currentUser = currentUser;
	}

	@GetMapping
	public HomeResponse get(Authentication auth) {
		return service.get(currentUser.requireId(auth));
	}

}
